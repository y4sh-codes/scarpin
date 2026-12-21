"""Check the document parts without rendering slides or running embedded content."""
import posixpath
import struct
import sys
import zipfile
import zlib
from xml.etree.ElementTree import ParseError

from defusedxml.ElementTree import fromstring
from defusedxml.common import DefusedXmlException

PACKAGE_REL = "{http://schemas.openxmlformats.org/package/2006/relationships}"
CONTENT = "{http://schemas.openxmlformats.org/package/2006/content-types}"
PRESENTATION_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"
SLIDE_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.slide+xml"
NAMESPACES = (
    ("http://schemas.openxmlformats.org/presentationml/2006/main",
     "http://schemas.openxmlformats.org/officeDocument/2006/relationships"),
    ("http://purl.oclc.org/ooxml/presentationml/main",
     "http://purl.oclc.org/ooxml/officeDocument/relationships"),
)


class InvalidPresentation(Exception):
    pass


def require(condition):
    if not condition:
        raise InvalidPresentation()


def check_pptx(path):
    remaining_xml_bytes = 16 * 1024 * 1024
    with zipfile.ZipFile(path) as archive:
        require(len(archive.infolist()) == len(archive.NameToInfo))

        def read_xml(name):
            nonlocal remaining_xml_bytes
            entry = archive.getinfo(name)
            require(0 < entry.file_size <= min(remaining_xml_bytes, 2 * 1024 * 1024))
            remaining_xml_bytes -= entry.file_size
            return fromstring(archive.read(entry), forbid_dtd=True)

        def relationships(name):
            root = read_xml(name)
            require(root.tag == PACKAGE_REL + "Relationships")
            entries = root.findall(PACKAGE_REL + "Relationship")
            indexed = {entry.attrib["Id"]: entry for entry in entries}
            require(len(indexed) == len(entries))
            return indexed

        content = read_xml("[Content_Types].xml")
        require(content.tag == CONTENT + "Types")
        overrides = content.findall(CONTENT + "Override")
        types = {entry.attrib["PartName"]: entry.attrib["ContentType"] for entry in overrides}
        require(len(types) == len(overrides))
        main = [name for name, mime in types.items() if mime == PRESENTATION_TYPE]
        require(len(main) == 1 and main[0].startswith("/"))
        main_name = main[0][1:]
        presentation = read_xml(main_name)

        for ns, rel in NAMESPACES:
            prefix = "{" + ns + "}"
            if presentation.tag == prefix + "presentation":
                break
        else:
            raise InvalidPresentation()

        def local_target(entry, source, kind):
            require(entry.get("Type") == rel + "/" + kind and entry.get("TargetMode", "Internal") == "Internal")
            raw = entry.attrib["Target"]
            require(raw and not any(char in raw for char in "\\:#?%"))
            target = posixpath.normpath(posixpath.join(source, raw)).lstrip("/")
            require(not target.startswith("../"))
            return target

        root_rels = relationships("_rels/.rels")
        require(any(local_target(entry, "", "officeDocument") == main_name
                    for entry in root_rels.values() if entry.get("Type") == rel + "/officeDocument"))
        folder, name = posixpath.split(main_name)
        rels = relationships(posixpath.join(folder, "_rels", name + ".rels"))
        slides = presentation.findall(f"{prefix}sldIdLst/{prefix}sldId")
        require(slides)
        slide_names = set()
        slide_ids = set()
        for slide in slides:
            slide_id = int(slide.attrib["id"])
            require(slide_id >= 256 and slide_id not in slide_ids)
            slide_ids.add(slide_id)
            relation = rels[slide.attrib["{" + rel + "}id"]]
            name = local_target(relation, folder, "slide")
            require(name not in slide_names and types.get("/" + name) == SLIDE_TYPE)
            slide_names.add(name)
            root = read_xml(name)
            require(root.tag == prefix + "sld" and root.find(prefix + "cSld") is not None)


def check_ppt(path):
    import olefile

    with olefile.OleFileIO(path, raise_defects=olefile.DEFECT_INCORRECT) as document:
        with document.openstream("Current User") as stream:
            current = stream.read(32)
        require(len(current) >= 20 and struct.unpack_from("<H", current, 2)[0] == 0x0FF6)
        token, edit = struct.unpack_from("<II", current, 12)
        require(token == 0xE391C05F)
        with document.openstream("PowerPoint Document") as stream:
            data = stream.read()

    def record(position, limit):
        require(0 <= position <= limit - 8)
        flags, kind, size = struct.unpack_from("<HHI", data, position)
        end = position + 8 + size
        require(end <= limit)
        return flags & 15, kind, end

    _, kind, end = record(edit, len(data))
    require(kind == 0x0FF5 and end - edit >= 36)
    directory, document_id = struct.unpack_from("<II", data, edit + 20)
    _, kind, limit = record(directory, len(data))
    require(kind in (0x1771, 0x1772) and document_id != 0)
    # Check that the active edit references bounded records and identifies the document.
    document_offsets = {}
    seen_edits = set()
    while True:
        require(edit not in seen_edits)
        seen_edits.add(edit)
        _, kind, end = record(edit, len(data))
        require(kind == 0x0FF5 and end - edit >= 36)
        previous, directory = struct.unpack_from("<II", data, edit + 16)
        _, kind, limit = record(directory, len(data))
        require(kind in (0x1771, 0x1772))
        position = directory + 8
        while position < limit:
            require(position + 4 <= limit)
            group = struct.unpack_from("<I", data, position)[0]
            first, count = group & 0xFFFFF, group >> 20
            position += 4
            require(count and position + count * 4 <= limit)
            for index in range(count):
                offset = struct.unpack_from("<I", data, position + 4 * index)[0]
                record(offset, len(data))
                document_offsets.setdefault(first + index, offset)
            position += count * 4
        if previous == 0:
            break
        edit = previous

    offset = document_offsets[document_id]
    version, kind, end = record(offset, len(data))
    require(version == 15 and kind == 1000)
    _, kind, child_end = record(offset + 8, end)
    require(kind == 1001 and child_end > offset + 16)
    has_slide = False
    for position in document_offsets.values():
        version, kind, end = record(position, len(data))
        if kind == 1006:
            require(version == 15)
            _, child, child_end = record(position + 8, end)
            require(child == 1007 and child_end > position + 16)
            has_slide = True
    require(has_slide)


if __name__ == "__main__":
    try:
        (check_ppt if sys.argv[1] == ".ppt" else check_pptx)(sys.argv[2])
    except (InvalidPresentation, zipfile.BadZipFile, KeyError, ValueError, OSError,
            ParseError, DefusedXmlException, NotImplementedError, RuntimeError,
            EOFError, struct.error, zlib.error):
        sys.exit(10)

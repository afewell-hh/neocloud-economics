"""Read the fixed EIA table from a monthly ZIP on stdin. No files are extracted."""
import hashlib
import io
import json
import re
import sys
import xml.etree.ElementTree as ET
from zipfile import BadZipFile, ZipFile


def require(ok, message):
    if not ok:
        raise ValueError(message)


def member(package, name, limit):
    matches = [entry for entry in package.infolist() if entry.filename == name]
    require(len(matches) == 1, "missing or duplicate " + name)
    require(matches[0].file_size <= limit, "oversized " + name)
    return package.read(matches[0])


def xml(book, name):
    data = member(book, name, 4 * 1024 * 1024)
    require(b"<!DOCTYPE" not in data.upper(), "unexpected document type")
    return ET.fromstring(data)


def read(data):
    with ZipFile(io.BytesIO(data)) as issue:
        raw = member(issue, "Table_5_06_A.xlsx", 2 * 1024 * 1024)
    with ZipFile(io.BytesIO(raw)) as book:
        sheets = [name for name in book.namelist()
                  if re.fullmatch(r"xl/worksheets/sheet[0-9]+\.xml", name)]
        require(sheets == ["xl/worksheets/sheet1.xml"], "unexpected worksheets")
        strings = ["".join(t.text or "" for t in item.findall(".//{*}t"))
                   for item in xml(book, "xl/sharedStrings.xml").findall("{*}si")]
        cells = {}
        prices = {"F49", "G49", "F55", "G55"}
        required = prices | {"A1", "A2", "F3", "F4", "G4", "A49", "A55", "A67"}
        for cell in xml(book, sheets[0]).findall(".//{*}sheetData/{*}row/{*}c"):
            ref = cell.get("r")
            if ref not in required:
                continue
            require(ref not in cells and cell.find("{*}f") is None, "duplicate or computed cell")
            value = cell.findtext("{*}v", "")
            if ref in prices:
                require(cell.get("t", "n") == "n" and re.fullmatch(r"[0-9]+(?:\.[0-9]{1,2})?", value),
                        "unexpected price in " + ref)
                cells[ref] = float(value)
            else:
                require(cell.get("t") == "s" and value.isdecimal(), "unexpected label in " + ref)
                cells[ref] = " ".join(strings[int(value)].split())
        require(set(cells) == required, "missing reference cells")
    return {"sha256": hashlib.sha256(raw).hexdigest(), "cells": cells}


if __name__ == "__main__":
    payload = sys.stdin.buffer.read(64 * 1024 * 1024 + 1)
    try:
        require(len(payload) <= 64 * 1024 * 1024, "oversized packet")
        print(json.dumps(read(payload)))
    except (ValueError, IndexError, ET.ParseError, BadZipFile) as error:
        sys.exit("Workbook review stopped: " + str(error))

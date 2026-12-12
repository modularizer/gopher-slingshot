"""Compare STUN binding checks sent/received by disposable test browsers; emit no raw packets."""
import hashlib
import json
import struct
import sys
from collections import defaultdict

stream = open(sys.argv[1], "rb")
salt = sys.argv[2].encode()
header = stream.read(24)
endian = "<" if header[:4] in (b"\xd4\xc3\xb2\xa1", b"\x4d\x3c\xb2\xa1") else ">"
assert len(header) == 24 and header[:4] in (
    b"\xd4\xc3\xb2\xa1", b"\x4d\x3c\xb2\xa1", b"\xa1\xb2\xc3\xd4", b"\xa1\xb2\x3c\x4d",
)
link = struct.unpack_from(endian + "I", header, 20)[0] & 65535
assert link in (113, 276), f"Unsupported link type {link}"
checks = defaultdict(set)
replies = defaultdict(set)
errors = defaultdict(set)
while h := stream.read(16):
    if len(h) < 16:
        break
    _, _, length, _ = struct.unpack(endian + "4I", h)
    pkt = stream.read(length)
    offset = 16 if link == 113 else 20
    ip = pkt[offset:]
    if len(ip) < 28 or ip[0] >> 4 != 4 or ip[9] != 17:
        continue
    outgoing = (pkt[1] if link == 113 else pkt[10]) == 4
    way = "out" if outgoing else "in"
    udp = ip[(ip[0] & 15) * 4:]
    data = udp[8:]
    if len(data) < 20 or data[4:8] != b"\x21\x12\xa4\x42":
        continue
    token = hashlib.sha256(salt + data[8:20]).hexdigest()[:16]
    kind = data[:2]
    cursor = 20
    is_peer = False
    while cursor + 4 <= len(data):
        attr, n = struct.unpack_from("!HH", data, cursor)
        if attr == 6:  # A peer ICE check has a USERNAME; plain STUN discovery does not.
            is_peer = b":" in data[cursor + 4: cursor + 4 + n]
            break
        cursor += 4 + ((n + 3) & ~3)
    if kind == b"\x00\x01" and is_peer:
        checks[way].add(token)
    if kind == b"\x01\x01":
        replies[way].add(token)
    if kind == b"\x01\x11":
        errors[way].add(token)

print(json.dumps({
    "peerChecks": {way: sorted(checks[way])[:300] for way in ("in", "out")},
    "bindingReplies": {way: sorted(replies[way])[:300] for way in ("in", "out")},
    "bindingErrors": {way: sorted(errors[way])[:300] for way in ("in", "out")},
}))

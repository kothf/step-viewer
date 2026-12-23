# Bring up lo inside a fresh network namespace (no `ip` in minimal images).
import socket, fcntl, struct
s = socket.socket()
ifr = struct.pack("16sH14s", b"lo", 0, b"\0" * 14)
f = struct.unpack("16sH14s", fcntl.ioctl(s, 0x8913, ifr))[1]
fcntl.ioctl(s, 0x8914, struct.pack("16sH14s", b"lo", f | 1, b"\0" * 14))

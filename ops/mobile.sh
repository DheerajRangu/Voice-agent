#!/bin/sh
# Run from the repo root after building frontend/dist.
set -eu
umask 077
host=${1:-127.0.0.1}
python3 - "$host" <<'PY'
import sys, ipaddress as ip
addr=ip.IPv4Address(sys.argv[1])
if not any(addr in ip.ip_network(net) for net in ("127.0.0.1/32","10.0.0.0/8","172.16.0.0/12","192.168.0.0/16")):
    sys.exit("Choose a loopback or private LAN IPv4 address")
PY
test -f frontend/dist/index.html
mkdir -p .mobile
chmod 700 .mobile
cd .mobile
if ! test -f ca.pem; then
  openssl req -x509 -newkey rsa:2048 -nodes -days 7 -sha256 -subj '/CN=RREX Temporary Development CA' -keyout ca.key -out ca.pem -addext basicConstraints=critical,CA:TRUE -addext keyUsage=critical,keyCertSign,cRLSign
fi
openssl x509 -in ca.pem -checkend 60 -noout || { echo "Retire expired .mobile and remove phone trust before regenerating"; exit 1; }
openssl x509 -in ca.pem -outform DER -out phone.cer
openssl x509 -in ca.pem -noout -fingerprint -sha256
openssl req -new -newkey rsa:2048 -nodes -subj "/CN=$host" -keyout server.key -out leaf.csr
printf 'subjectAltName=IP:%s\nextendedKeyUsage=serverAuth\nbasicConstraints=critical,CA:FALSE\n' "$host" > leaf.ext
openssl x509 -req -in leaf.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 2 -sha256 -extfile leaf.ext -out server.pem
if command -v swift >/dev/null; then swift ../ops/mobile-qr.swift "https://$host:4443/" mobile.png; fi
cd ../frontend
exec node --input-type=module - "$host" <<'JS'
import {preview} from 'vite'
import {readFileSync} from 'node:fs'
const https={key:readFileSync('../.mobile/server.key'),cert:readFileSync('../.mobile/server.pem')}
import {networkInterfaces} from 'node:os'
import {BlockList} from 'node:net'
const host=process.argv[2]
const iface=Object.values(networkInterfaces()).flat().find(n=>n.address===host)
if(!iface?.cidr)throw Error("Select this Mac's private network address")
const allowed=new BlockList()
allowed.addSubnet(host,Number(iface.cidr.split('/')[1]))
const server=await preview({preview:{https,host:process.argv[2],port:4443,strictPort:true,cors:false,proxy:{'/api':{target:process.env.RREX_MOBILE_ISOLATED==='1'?'http://127.0.0.1:8027':'http://127.0.0.1:8017',ws:true}}}})
server.httpServer.prependListener('connection',socket=>{
  if(!socket.remoteAddress||!allowed.check(socket.remoteAddress))socket.destroy()
})
server.printUrls()
console.log('Diagnostics at https://'+host+':4443/phone-check.html')

JS

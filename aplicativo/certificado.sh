#!/usr/bin/env bash
# Faz o certificado (público) a partir da chave em $1/k.der. Datas e número fixos: a mesma chave dá sempre o mesmo certificado, que o Android exige para atualizar o app
set -e; cd "$1"; mkdir -p s; : > i; echo 01 > n
printf '[ca]\ndefault_ca=c\n[c]\nnew_certs_dir=s\ndatabase=i\nserial=n\ndefault_md=sha256\npolicy=p\n[p]\ncommonName=supplied\n[req]\ndistinguished_name=d\n[d]\n' > c.cnf
openssl req -new -config c.cnf -key k.der -keyform DER -subj /CN=LiveCity -out r.csr
openssl pkey -in k.der -inform DER -out k.pem
openssl ca -batch -selfsign -config c.cnf -keyfile k.pem -in r.csr -startdate 20261229000000Z -enddate 20591231000000Z -notext -out cert.pem 2>/dev/null
rm k.pem; openssl x509 -in cert.pem -noout -fingerprint -sha1

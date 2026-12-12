#!/usr/bin/env bash
# Two real guest kernels and Chrome instances; app files, broker, and ICE settings stay public/default.
set -euo pipefail
command -v ssh >/dev/null
if ! sudo test -c /dev/kvm; then
  echo "This runner does not expose KVM; no LAN game test was run." >&2
  exit 2
fi
out="$(pwd)/qa-lan-output"
source_script="$(pwd)/scripts/qa-live-vm.mjs"
archived_source="$(pwd)/archive-source/apps/web/dist"
mkdir -p "$out"
cd "$RUNNER_TEMP"
mkdir gopher-lan
cd gopher-lan

cleanup() {
  for i in 11 12; do
    if [[ -e vm$i.pid ]]; then sudo kill "$(sudo cat "vm$i.pid")" 2>/dev/null || true; fi
  done
}
trap cleanup EXIT
sudo apt-get update -qq > "$out/host-apt.log"
sudo apt-get install -y -qq --no-install-recommends qemu-system-x86 qemu-utils cloud-image-utils > "$out/host-apt.log" &
host_deps=$!
npm install --prefix pw --no-audit --no-fund playwright@1.65.2 &
pw_deps=$!
image=https://cloud.debian.org/images/cloud/bookworm/latest
curl -fLsS --retry 2 "$image/SHA512SUMS" -o SHA512SUMS
curl -fLsS --retry 2 "$image/debian-12-genericcloud-amd64.qcow2" -o debian-12-genericcloud-amd64.qcow2
grep 'debian-12-genericcloud-amd64.qcow2$' SHA512SUMS | sha512sum --check -
wait "$host_deps"
wait "$pw_deps"

bridge=qalan
sudo ip link add "$bridge" type bridge
sudo ip addr add 192.168.253.1/24 dev "$bridge"
sudo ip link set "$bridge" up
sudo sysctl -w net.ipv4.ip_forward=1
sudo iptables -t nat -A POSTROUTING -s 192.168.253.0/24 ! -d 192.168.253.0/24 -j MASQUERADE
sudo iptables -I FORWARD -i "$bridge" -s 192.168.253.0/24 -j ACCEPT
sudo iptables -I FORWARD -o "$bridge" -d 192.168.253.0/24 -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT
ssh-keygen -q -t ed25519 -N '' -f vm_key
for i in 11 12; do
  mac="52:54:00:74:12:$i"
  sudo ip tuntap add "tapqa$i" mode tap user "$USER"
  sudo ip link set "tapqa$i" master "$bridge"
  sudo ip link set "tapqa$i" up
  cat > "network$i" <<CONFIG
version: 2
ethernets:
  primary:
    match:
      macaddress: "$mac"
    dhcp4: false
    addresses: [192.168.253.$i/24]
    nameservers:
      addresses: [1.1.1.1, 8.8.8.8]
    routes:
      - to: default
        via: 192.168.253.1
CONFIG
  cat > "userdata$i" <<CONFIG
#cloud-config
hostname: gopher-qa-$i
users:
  - name: tester
    shell: /bin/bash
    sudo: ALL=(ALL) NOPASSWD:ALL
    ssh_authorized_keys:
      - $(cat vm_key.pub)
ssh_pwauth: false
CONFIG
  printf 'instance-id: gopher-%s\n' "$i" > "metadata$i"
  cloud-localds --network-config="network$i" "seed$i.img" "userdata$i" "metadata$i"
  qemu-img create -f qcow2 -F qcow2 -b "$(pwd)/debian-12-genericcloud-amd64.qcow2" "vm$i.qcow2" 12G
  sudo qemu-system-x86_64 -enable-kvm -cpu host -smp 2 -m 2200 \
    -daemonize -display none -serial "file:$out/boot-$i.log" -pidfile "vm$i.pid" \
    -drive "file=vm$i.qcow2,if=virtio,format=qcow2" \
    -drive "file=seed$i.img,if=virtio,format=raw,readonly=on" \
    -netdev "tap,id=test,ifname=tapqa$i,script=no,downscript=no" \
    -device "virtio-net-pci,netdev=test,mac=$mac"
done

opts=(-i "$(pwd)/vm_key" -o ConnectTimeout=4 -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile="$(pwd)/vm_hosts")
for i in 11 12; do
  (
    dest="tester@192.168.253.$i"
    ready=0
    for _ in $(seq 1 45); do
      if ssh "${opts[@]}" "$dest" true 2>/dev/null; then ready=1; break; fi
      sleep 3
    done
    (( ready == 1 ))
    ssh "${opts[@]}" "$dest" 'cloud-init status --wait && sudo apt-get update -qq && sudo apt-get install -y -qq --no-install-recommends chromium ca-certificates'
    ssh "${opts[@]}" "$dest" 'mkdir qa'
    scp "${opts[@]}" -p "$(command -v node)" "$source_script" "$dest:qa/"
    tar czf - -C pw node_modules | ssh "${opts[@]}" "$dest" 'tar xzf - -C qa'
    ssh "${opts[@]}" "$dest" 'mkdir qa/archive'
    tar cf - -C "$archived_source" . | ssh "${opts[@]}" "$dest" 'tar xf - -C qa/archive' 
    if [[ "$i" == 12 ]]; then
      ssh "${opts[@]}" "$dest" 'cd qa && PATH="$PWD:$PATH" ./node node_modules/playwright/cli.js install --with-deps webkit'
    fi
  ) > "$out/setup-$i.log" 2>&1 &
  if [[ "$i" == 11 ]]; then first=$!; else second=$!; fi
done
wait "$first"
wait "$second"

fails=0
for trial in 1 2; do
  room="QA${GITHUB_RUN_ID}R${GITHUB_RUN_ATTEMPT}T$trial"
  revision="$QA_REVISION"
  env_old=""
  if [[ "$trial" == 1 ]]; then
    revision="$QA_OLD_REVISION"
    env_old='QA_ARCHIVED_BUILD=$HOME/qa/archive'
  fi
  path="$(pwd)/mdns-$trial.pcap"
  sudo timeout --signal=INT 102 tcpdump -i qalan -U -w "$path" 'udp port 5353' >/dev/null 2>&1 &
  cap=$!
  for i in 11 12; do
    (
      if [[ "$i" == 11 ]]; then name=Juniper; engine=chromium; else name=Spruce; engine=webkit; fi
      dest="tester@192.168.253.$i"
      ssh "${opts[@]}" "$dest" "cd qa && QA_JOIN_ONLY=1 $env_old QA_ENGINE=$engine QA_PLAYER=$name QA_ROOM=$room QA_REVISION=$revision PLAYWRIGHT_MODULE=\$HOME/qa/node_modules/playwright/index.mjs CHROME_BIN=/usr/bin/chromium ./node qa-live-vm.mjs"
    ) > "$out/play-$trial-$i.log" 2>&1 &
    if [[ "$i" == 11 ]]; then first=$!; else second=$!; fi
  done
  wait "$first" || fails=$((fails+1))
  wait "$second" || fails=$((fails+1))
  for i in 11 12; do cat "$out/play-$trial-$i.log"; done
  wait "$cap" || true
  if sudo test -r "$path"; then
    count="$(sudo tcpdump -n -r "$path" 2>/dev/null | wc -l)"
    printf 'Trial %s captured %s LAN mDNS datagrams (no addresses exported).\n' "$trial" "$count" | tee "$out/mdns-$trial.log"
  fi
done
exit "$fails"

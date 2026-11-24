echo "== who am I in the container =="
id; echo "home: $HOME"
useradd -m -s /bin/bash alice 2>/dev/null; useradd -m -s /bin/bash bob 2>/dev/null
echo "== two users, one shared file =="
mkdir /srv/data && echo "ledger" > /srv/data/ledger.txt && chown alice:alice /srv/data/ledger.txt && chmod 640 /srv/data/ledger.txt
ls -l /srv/data/ledger.txt | awk '{print $1, $3, $4}'
echo "alice reads: $(runuser -u alice -- cat /srv/data/ledger.txt)"
echo "bob reads: $(runuser -u bob -- cat /srv/data/ledger.txt 2>&1)"
echo "== adding bob to alice's group =="
usermod -aG alice bob; id bob | cut -d' ' -f1,3
echo "bob reads now: $(runuser -u bob -- cat /srv/data/ledger.txt 2>&1)"
echo "== writing needs write permission =="
(runuser -u bob -- bash -c 'echo more >> /srv/data/ledger.txt' 2>&1) | head -1
chmod 660 /srv/data/ledger.txt; runuser -u bob -- bash -c 'echo more >> /srv/data/ledger.txt' && echo "bob appended after chmod 660: $(wc -l < /srv/data/ledger.txt) lines"
echo "== running as root is different =="
echo "root can read any file: $(cat /etc/shadow | wc -l) lines of /etc/shadow; alice: $(runuser -u alice -- cat /etc/shadow 2>&1)"
echo "== the least privilege habit =="
runuser -u alice -- bash -c 'id -u; touch /etc/x 2>&1 | head -1; echo "can write to her home: $(touch ~/ok && echo yes)"'
grep -E '^(root|alice|bob):' /etc/passwd | cut -d: -f1,3,4,6,7

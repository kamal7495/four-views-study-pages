set -u
cd /tmp && rm -rf d && mkdir d && cd d
echo "== disk usage and what df reports =="
df -h / | tail -1 | awk '{print "root filesystem: size " $2 ", used " $3 ", avail " $4 " on " $6}'
df -h /dev/shm | tail -1 | awk '{print "/dev/shm (tmpfs, in memory): size " $2 " mounted on " $6}'
echo "== real size against apparent size: sparse files =="
truncate -s 100M sparse.img; dd if=/dev/zero of=real.img bs=1M count=20 2>/dev/null
ls -l sparse.img real.img | awk '{print $5, $9, "(apparent)"}'; du -k sparse.img real.img | awk '{print $1 " KB", $2, "(allocated)"}'
echo "== du shows where the space went =="
mkdir -p a b; dd if=/dev/zero of=a/big bs=1M count=8 2>/dev/null; dd if=/dev/zero of=b/small bs=1M count=1 2>/dev/null
du -sk a b | sort -rn | awk '{print $1 " KB", $2}'
echo "== inodes: running out of files, not bytes =="
df -i / | tail -1 | awk '{print "inodes: " $2 " total, " $3 " used (" $5 ")"}'
mkdir many; for i in $(seq 1 3000); do : > "many/f$i"; done; echo "3,000 empty files created: $(du -sk many | cut -f1) KB of blocks in total but 3,000 more inodes"
echo "== deleting an open file does not free its space =="
dd if=/dev/zero of=held.log bs=1M count=10 2>/dev/null; exec 7< held.log
before=$(df -k . | tail -1 | awk '{print $3}'); rm held.log; after=$(df -k . | tail -1 | awk '{print $3}')
echo "usage before rm: ${before} KB, right after rm (descriptor still open): ${after} KB: space freed = $((before - after)) KB"
echo "the file still exists as: $(readlink /proc/$$/fd/7)"; exec 7<&-
after2=$(df -k . | tail -1 | awk '{print $3}'); echo "after closing it: ${after2} KB (freed $((before - after2)) KB)"
echo "== hard link count and inode numbers =="
echo x > one; ln one two; echo "same inode: $([ $(stat -c %i one) = $(stat -c %i two) ] && echo yes), link count $(stat -c %h one)"; rm one; echo "after removing one name: link count $(stat -c %h two), contents still: $(cat two)"
echo "== tmpfs is memory-backed =="
mount | awk '$3 == "/dev/shm" {print $5}' | head -1

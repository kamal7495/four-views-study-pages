set -u
echo "running as uid $(id -u), not root, so permission checks apply"
cd /tmp && rm -rf lab && mkdir lab && cd lab
echo "== a file's mode, owner and size =="
echo hello > notes.txt; ls -l notes.txt | awk '{print $1, $3, $4, $5, $9}'
echo "umask is $(umask): new files get mode 666 minus the mask = $(stat -c %a notes.txt)"
echo "== changing the mode =="
chmod 640 notes.txt; stat -c '%a %A' notes.txt
chmod u+x,g-r notes.txt; stat -c '%a %A (u+x, g-r)' notes.txt
chmod 600 notes.txt; stat -c '%a %A' notes.txt
echo "== directories need x to be entered =="
mkdir secret && echo data > secret/f && chmod 644 secret   # r but no x on the directory
(cat secret/f) 2>&1 | head -1 || true
chmod 755 secret; cat secret/f
echo "== umask changes defaults =="
( umask 077; touch private.txt; stat -c '%a private.txt (umask 077)' private.txt )
( umask 002; touch shared.txt; stat -c '%a shared.txt (umask 002)' shared.txt )
echo "== links =="
echo original > a.txt; ln a.txt hard.txt; ln -s a.txt soft.txt
stat -c '%A links=%h  %N' a.txt hard.txt soft.txt
rm a.txt; echo "after removing a.txt: hard link still reads: $(cat hard.txt); symlink reads: $(cat soft.txt 2>&1)"
echo "== special bits =="
touch tool; chmod 4755 tool; stat -c '%a %A (setuid: runs as the file owner)' tool
mkdir shared_dir; chmod 1777 shared_dir; stat -c '%a %A (sticky bit: only owners may delete their files)' shared_dir
stat -c '/tmp is %a %A' /tmp

export HF_HUB_OFFLINE=1
while true; do
  n=$(grep -vxFf /tmp/ko/doing2.txt /tmp/ko/todo2.txt | head -1); [ -z "$n" ] && { [ -f /tmp/ko/nomore2 ] && break; sleep 5; continue; }
  z=$(ls /mnt/user-data/uploads/Music/KO-voice/out/rest-$n-*.zip | head -1); s=$(basename $z .zip | sed 's/^rest-[0-9]*-feel2\{0,1\}-//'); (cd /tmp/ko/v7raw && unzip -qo $z); python3 /tmp/ko/jv2/feel.py q $s > /tmp/ko/bq.log 2>&1; for i in 1 2 3; do python3 /tmp/ko/jv2/feel.py m $s > /tmp/ko/bm.log 2>&1 && break; done; echo $n >> /tmp/ko/doing2.txt
done

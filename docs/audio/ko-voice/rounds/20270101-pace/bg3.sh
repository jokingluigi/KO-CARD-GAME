export HF_HUB_OFFLINE=1; touch /tmp/ko/doing3.txt
while true; do
  for z in /mnt/user-data/uploads/Music/KO-voice/out/rest-*-fast-*.zip; do
    n=$(basename $z .zip); [ "$n" = rest-088-fast-try ] && continue; grep -qx "$n" /tmp/ko/doing3.txt && continue; [ $(( $(date +%s) - $(stat -c %Z $z) )) -lt 5 ] && continue
    s=${n#rest-???-fast-}; cd /tmp/ko/v7raw && unzip -qo $z || continue; cd /tmp/ko/jv2; python3 feel.py q $s > /tmp/ko/bq3.log 2>&1; for i in 1 2 3; do python3 feel.py m $s > /tmp/ko/bm3.log 2>&1 && break; done; echo $n >> /tmp/ko/doing3.txt
  done
  [ -f /tmp/ko/nomore3 ] && break; sleep 5
done

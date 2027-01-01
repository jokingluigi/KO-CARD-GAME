cd /tmp/ko/jv2; for s in a b c d; do python3 act.py $1 $s "$2" > /tmp/ko/act-$s.log 2>&1 || { echo 실패 $s; tail -2 /tmp/ko/act-$s.log; }; done; python3 act.py $1 show

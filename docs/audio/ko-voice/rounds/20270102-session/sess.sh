cd /tmp/ko/jv2; for s in a b c d; do python3 sess.py $1 $2 $s > /tmp/ko/sess-$s.log 2>&1 || { echo 실패 $s; tail -3 /tmp/ko/sess-$s.log; }; done; python3 sess.py $1 $2 show

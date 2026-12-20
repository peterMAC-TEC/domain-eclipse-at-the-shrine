export QA_URL='http://127.0.0.1:4232/?qa'
for v in "360 640 1" "800 400 1" "480 800 1" "768 1024 1" "1280 800 0" "2560 1080 0"; do timeout 400 node qa/fight-set.mjs $v medium; done
for q in low medium high; do timeout 200 node qa/perf.mjs $q 1; timeout 250 node qa/perf.mjs $q 4; done

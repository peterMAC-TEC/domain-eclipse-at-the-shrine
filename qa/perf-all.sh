export QA_URL='http://127.0.0.1:4232/?qa'
for q in low medium high; do timeout 240 node qa/perf.mjs $q 1; timeout 300 node qa/perf.mjs $q 4; done

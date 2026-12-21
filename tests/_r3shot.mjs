import { launch } from './cdp.mjs';
const [url, out, w = '1500', h = '700'] = process.argv.slice(2);
const b = await launch({ url, width: +w, height: +h }); await new Promise((r) => setTimeout(r, 2500)); await b.shot(out); console.log(b.logs.slice(0,3)); await b.close(); process.exit(0);

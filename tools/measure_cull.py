import os, sys, json
sys.path.insert(0,'tools')
from harness import serve, browser
with serve() as url, browser(1200,900) as page:
    page.goto(url+"/apps/cull/", wait_until="load")
    page.click("#btn-sample")
    page.wait_for_selector("#view-review:not([hidden])", timeout=60000)
    page.wait_for_timeout(800)
    out = page.evaluate("""() => {
      const items = window.__CULL__.state.items;
      const ham = (a,b)=>{const p=(x)=>{x=x-((x>>>1)&0x55555555);x=(x&0x33333333)+((x>>>2)&0x33333333);x=(x+(x>>>4))&0x0f0f0f0f;return (x*0x01010101)>>>24;};
        const ah=[parseInt(a.slice(0,8),16)>>>0,parseInt(a.slice(8),16)>>>0], bh=[parseInt(b.slice(0,8),16)>>>0,parseInt(b.slice(8),16)>>>0];
        return p((ah[0]^bh[0])>>>0)+p((ah[1]^bh[1])>>>0);};
      const hamF = (a,b)=>{ if(!a||!b||a.length!==b.length) return 999; let t=0; const pc=(x)=>{x=x-((x>>>1)&0x55555555);x=(x&0x33333333)+((x>>>2)&0x33333333);x=(x+(x>>>4))&0x0f0f0f0f;return (x*0x01010101)>>>24;};
        for(let i=0;i<a.length;i+=8) t += pc((parseInt(a.slice(i,i+8),16)^parseInt(b.slice(i,i+8),16))>>>0); return t;};
      const mad = (a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=Math.abs(a[i]-b[i]);return s/a.length;};
      const pairs = [];
      for (let i=0;i<items.length;i++) for (let j=i+1;j<items.length;j++) {
        pairs.push({a:items[i].name, b:items[j].name, ham:ham(items[i].hash,items[j].hash), fine:hamF(items[i].fine,items[j].fine), mad:+mad(items[i].sig,items[j].sig).toFixed(1)});
      }
      pairs.sort((x,y)=>x.mad-y.mad);

      pairs.sort((x,y)=>x.fine-y.fine);
      return pairs.slice(0, 30).concat(pairs.filter(p=>(p.a.includes('20261208-081')&&p.b.includes('20261208-081'))||(p.a.includes('20261122')&&p.b.includes('20261208'))).slice(0,4));
    }""")
    for p in out:
        print(f"{p['ham']:>3} {p['fine']:>4} {p['mad']:>6}  {p['a'][:32]:<34} {p['b'][:32]}")

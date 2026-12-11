import json, statistics, collections, sys

def load(p): return [json.loads(l) for l in open(p)]
clean = load('out-final-clean.jsonl'); poll = load('out-final-polluted.jsonl'); build = load('out-final-build.jsonl')

# build-small-4.jsonl: one process per row and round, 3 rounds; the first build, builds 2 to 21 and the second half of the builds, the median of the rounds
_small = collections.defaultdict(list)
for r in load('build-small-4.jsonl'): _small[(r['geom'], r['tris'])].append(r)
small = [ { 'geom': k[0], 'tris': k[1], 'rounds': len(v), 'coldMs': statistics.median(x['coldMs'] for x in v), 'earlyMs': statistics.median(x['earlyMedianMs'] for x in v), 'lateMs': statistics.median(x['lateMedianMs'] for x in v) } for k, v in _small.items() ]

def fmt_ns(ns):
    if ns >= 1e6: return '%.1f ms' % (ns/1e6)
    if ns >= 1e3: return '%.1f us' % (ns/1e3)
    return '%d ns' % round(ns)

def fmt_ratio(x):
    return ('%.2fx' % x) if x < 10 else ('%.1fx' % x if x < 100 else '%dx' % round(x))

def rounds(rows):
    by = collections.defaultdict(lambda: {'mesh':[], 'bvh':[], 'bytes':0, 'hits':set(), 'hpr':0})
    for r in rows:
        if r['variant'] in ('mesh','bvh'):
            k=(r['geom'], r['tris']); by[k][r['variant']].append(r['medianNs']); by[k]['hits'].add(r['hitsSum']); by[k]['hpr']=r['hitsPerRay']
            if r['variant']=='bvh': by[k]['bytes']=r['bvhBytes']
    return by
rc = rounds(clean); rp = rounds(poll)

def stat(by, k):
    m=by[k]['mesh']; b=by[k]['bvh']
    rat=[x/y for x,y in zip(m,b)]
    return statistics.median(m)/statistics.median(b), min(rat), max(rat), statistics.median(m), statistics.median(b)

order = ['sphere','terrain','soup','soupbig']
names = {'sphere':'sphere','terrain':'terrain (heights)','soup':'small triangles at random','soupbig':'large triangles at random'}

which = sys.argv[1]
if which == 'main':
    print('| geometry | triangles | `Mesh` | `BVHMesh` | faster | the 5 rounds | bytes per triangle | hits per ray |')
    print('|---|---:|---:|---:|---:|---|---:|---:|')
    for g in order:
        for t in sorted(t for (gg,t) in rc if gg==g):
            if t < 24 and g != 'terrain': continue
            if g in ('sphere','terrain','soup','soupbig') and t in (36,) and g in ('soup','soupbig'): pass
            med,lo,hi,mm,bb = stat(rc,(g,t))
            v=rc[(g,t)]
            assert len(v['hits'])==1
            print('| %s | %d | %s | %s | %s | %s to %s | %.1f | %.2f |' % (names[g], t, fmt_ns(mm), fmt_ns(bb), fmt_ratio(med), fmt_ratio(lo).rstrip('x'), fmt_ratio(hi).rstrip('x'), v['bytes']/t, v['hpr']))
elif which == 'polluted':
    print('| geometry | triangles | clean | polluted | the 5 rounds, polluted |')
    print('|---|---:|---:|---:|---|')
    for g in order:
        for t in sorted(t for (gg,t) in rp if gg==g):
            med,lo,hi,mm,bb = stat(rp,(g,t))
            cm = stat(rc,(g,t))[0]
            assert len(rp[(g,t)]['hits'])==1
            print('| %s | %d | %s | %s | %s to %s |' % (names[g], t, fmt_ratio(cm), fmt_ratio(med), fmt_ratio(lo).rstrip('x'), fmt_ratio(hi).rstrip('x')))
elif which == 'build':
    sav = {}
    for k,v in rc.items():
        sav[k] = statistics.median(v['mesh']) - statistics.median(v['bvh'])
    bd = {(r['geom'], r['tris']): r for r in build}
    def ms(x):
        if x < 0.1: return '%.3f' % x
        if x < 10: return '%.2f' % x
        if x < 100: return '%.1f' % x
        return '%d' % round(x)
    print('| geometry | triangles | first build | builds 2 to 21 | later builds | the hierarchy | while it is built | raycasts that equal the build, first / later |')
    print('|---|---:|---:|---:|---:|---:|---:|---|')
    for g in order:
        for r in sorted([x for x in small if x['geom']==g], key=lambda x: x['tris']):
            k=(g, r['tris'])
            s_ = sav[k]
            cold = r['coldMs']*1e6/s_; late = r['lateMs']*1e6/s_
            peak = '%d' % round(bd[k]['peakBytesPerTri']) if k in bd else '-'
            bt = rc[k]['bytes']/r['tris']
            print('| %s | %d | %s ms | %s ms | %s ms | %.0f bytes per triangle | %s | %.0f / %.0f |' % (names[g], r['tris'], ms(r['coldMs']), ms(r['earlyMs']), ms(r['lateMs']), bt, (peak + ' bytes per triangle') if peak != '-' else '-', cold, late))

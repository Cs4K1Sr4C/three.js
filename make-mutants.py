import sys
src=open('/tmp/claude-0/s/109114456749/scratchpad/wt-merge-sf82/examples/jsm/objects/BVHMesh.js').read()
M=[
 ('m01-no-bounds-padding','const BOUNDS_PADDING = 3e-7;','const BOUNDS_PADDING = 0;'),
 ('m02-padding-1e-9','const BOUNDS_PADDING = 3e-7;','const BOUNDS_PADDING = 3e-9;'),
 ('m03-tmax-short','tMax = ( far * ( 1 + 1e-6 ) + reach * 1e-9 ) / scale;','tMax = ( far * 0.999 ) / scale;'),
 ('m04-tmax-no-slack','tMax = ( far * ( 1 + 1e-6 ) + reach * 1e-9 ) / scale;','tMax = far / scale;'),
 ('m05-no-always-list','for ( let k = 0; k < always.length; k ++ ) candidates[ count ++ ] = always[ k ];','/* mutant */'),
 ('m06-no-sort','	if ( count < 32 ) {\n','	if ( false ) {\n'),
 ('m06b-no-sort-at-all','		candidates.subarray( 0, count ).sort();','		/* mutant */'),
 ('m07-leaf-short','for ( let k = 0; k < length; k ++ ) candidates[ count ++ ] = triangles[ start + k ];','for ( let k = 0; k < length - 1; k ++ ) candidates[ count ++ ] = triangles[ start + k ];'),
 ('m08-tfar-strict','if ( tNear <= tFar && tFar >= 0 ) {','if ( tNear < tFar && tFar >= 0 ) {'),
 ('m09-tfar-positive','if ( tNear <= tFar && tFar >= 0 ) {','if ( tNear <= tFar && tFar > 0 ) {'),
 ('m10-no-sliver-rule','if ( nx * nx + ny * ny + nz * nz <= SLIVER_SINE_SQUARED','if ( false && nx * nx + ny * ny + nz * nz <= SLIVER_SINE_SQUARED'),
 ('m11-sliver-rule-1e-6','const SLIVER_SINE_SQUARED = 1e-12;','const SLIVER_SINE_SQUARED = 1e-18;'),
 ('m12-floor-triangles','const triangleCount = Math.ceil( elementCount / 3 );','const triangleCount = Math.floor( elementCount / 3 );'),
 ('m13-faceindex','intersection.faceIndex = t;','intersection.faceIndex = t + 1;'),
 ('m14-no-normal-flip','intersection.normal.multiplyScalar( - 1 );','/* mutant */'),
 ('m15-no-query-padding','const padding = ( Math.abs( ox ) + Math.abs( oy ) + Math.abs( oz ) ) * 1e-12;','const padding = 0;'),
 ('m16-nonfinite-not-always','		if ( sum - sum !== 0 ) {\n\n			always.push( t );\n			continue;','		if ( sum - sum !== 0 ) {\n\n			continue;'),
 ('m17-backside','if ( material.side === BackSide ) {\n\n		intersect = ray.intersectTriangle( pC, pB, pA, true, point );','if ( material.side === BackSide ) {\n\n		intersect = ray.intersectTriangle( pA, pB, pC, true, point );'),
 ('m18-bounds-end-1','for ( let k = start; k < end; k ++ ) {\n\n			const t = triangles[ k ];\n			const i = t * 6;\n			const j = t * 3;','for ( let k = start; k < end - 1 || k === start; k ++ ) {\n\n			const t = triangles[ k ];\n			const i = t * 6;\n			const j = t * 3;'),
 ('m19-right-child-skip','stack[ sp ++ ] = u32[ o + 6 ];\n					node ++;','stack[ sp ++ ] = u32[ o + 6 ] + 1;\n					node ++;'),
 ('m20-equal-vertices-kept','if ( ( ax === bx && ay === by && az === bz ) || ( bx === cx && by === cy && bz === cz ) || ( ax === cx && ay === cy && az === cz ) ) continue;','if ( false ) continue;'),
 ('m21-far-ignored-dir-scale','const x = e[ 0 ] * dx + e[ 4 ] * dy + e[ 8 ] * dz;','const x = e[ 0 ] * dx + e[ 4 ] * dy;'),
 ('m22-slab-ignore-x','if ( t1 > tNear ) tNear = t1;\n\t\t\tif ( t2 < tFar ) tFar = t2;\n\n\t\t\tt1 = ( f32[ o + 1 ] - loY ) * iy;','\n\n\t\t\tt1 = ( f32[ o + 1 ] - loY ) * iy;'),
 ('m23-uv-skipped','intersection.uv1 = Triangle.getInterpolatedAttribute( uv1, a, b, c, barycoord, new Vector2() );','intersection.uv1 = Triangle.getInterpolatedAttribute( uv1, a, c, b, barycoord, new Vector2() );'),
 ('m26-unpadded-boxes','const BOUNDS_PADDING = 3e-7;','const BOUNDS_PADDING = 0; /* mutant */'),
 ('m24-matrix-row-guard-off','if ( far < Infinity && e[ 3 ] === 0 && e[ 7 ] === 0 && e[ 11 ] === 0 && e[ 15 ] === 1 ) {','if ( far < Infinity ) {'),
]
import os
M.append(('m27-unpadded-no-query-padding','const BOUNDS_PADDING = 3e-7;','const BOUNDS_PADDING = 0;'))
for name,old,new in M:
    n=src.count(old)
    if n!=1:
        print('SKIP',name,'occurrences',n); continue
    out=src.replace(old,new)
    if name=='m27-unpadded-no-query-padding': out=out.replace('const padding = ( Math.abs( ox ) + Math.abs( oy ) + Math.abs( oz ) ) * 1e-12;','const padding = 0;')
    open('mut/%s.js'%name,'w').write(out)
    print('ok',name)

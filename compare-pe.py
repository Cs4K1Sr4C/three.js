import json, sys
# usage: compare-pe.py <a.json> <b.json> ...   compares the first file with each of the others
files = sys.argv[1:]
data = [ json.load( open( f ) ) for f in files ]
base = { r[ 'asset' ]: r for r in data[ 0 ][ 'results' ] }
for d, f in zip( data[ 1: ], files[ 1: ] ):
	other = { r[ 'asset' ]: r for r in d[ 'results' ] }
	same = diff = errs = 0
	skinned_assets = skinned_meshes = 0
	problems = []
	for a, r in base.items():
		o = other.get( a )
		if o is None:
			problems.append( ( a, 'missing' ) ); continue
		if 'error' in r or 'error' in o:
			if r.get( 'error' ) == o.get( 'error' ): errs += 1
			else: problems.append( ( a, 'error differs', r.get( 'error' ), o.get( 'error' ) ) )
			continue
		if r[ 'geometrySha' ] == o[ 'geometrySha' ] and r[ 'skinWeightSha' ] == o[ 'skinWeightSha' ] and r[ 'verts' ] == o[ 'verts' ] and r[ 'meshes' ] == o[ 'meshes' ] and r[ 'skinned' ] == o[ 'skinned' ]:
			same += 1
		else:
			diff += 1; problems.append( ( a, 'DIFFERENT' ) )
		if r[ 'skinned' ]:
			skinned_assets += 1; skinned_meshes += r[ 'skinned' ]
	print( f'{files[ 0 ]} vs {f}: {same} equal, {diff} different, {errs} identical errors; assets with skinned meshes {skinned_assets} ( {skinned_meshes} skinned meshes ); total vertices {sum( r.get( "verts", 0 ) for r in base.values() )}' )
	for p in problems: print( '   ', p )

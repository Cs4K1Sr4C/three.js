// node --expose-gc micro.mjs <codeRoot> <clean|polluted> <outFile> <key>
// Small inputs: the cost of the guard that runs once per call ( Mesh, InstancedMesh, Line, Points with few vertices ), one process per key and mode.
import { appendFileSync } from 'node:fs';

const [ , , root, mode, outFile, key ] = process.argv;
const T = await import( root + '/src/Three.Core.js' );
const { BufferAttribute, BufferGeometry, BoxGeometry, Mesh, InstancedMesh, MeshBasicMaterial, LineBasicMaterial, PointsMaterial, Line, Points, Raycaster, Vector3, Matrix3, Matrix4, Box3 } = T;
const sink = { v: 0 };

function pollute() {

	const order = [ Float32Array, Uint16Array, Uint32Array, Uint8Array, Int16Array, Int8Array, Float64Array ];
	const m = new Matrix4().makeRotationAxis( new Vector3( 1, 2, 3 ).normalize(), 0.3 );
	const m3 = new Matrix3().getNormalMatrix( m );
	for ( let r = 0; r < 250; r ++ ) {

		for ( let k = 0; k < order.length; k ++ ) {

			const norm = k !== 0 && k !== 6 && k % 2 === 0;
			const a = new BufferAttribute( new order[ k ]( 3000 ), 3, norm );
			a.getX( 5 ); a.getY( 5 ); a.getZ( 5 ); a.getW( 5 ); a.setX( 5, 1 ); a.setY( 5, 1 ); a.setZ( 5, 1 ); a.setXY( 5, 1, 2 ); a.setXYZ( 5, 1, 2, 3 );
			const v = new Vector3(); for ( let i = 0; i < 1000; i ++ ) v.fromBufferAttribute( a, i );
			new Box3().setFromBufferAttribute( a );
			if ( r % 5 === 0 ) { a.applyMatrix4( m ); a.applyNormalMatrix( m3 ); }

		}

	}

}

if ( mode === 'polluted' ) pollute();

const OPS = {

	'Mesh.raycast, box, 12 triangles, 2 hits': () => {

		const mesh = new Mesh( new BoxGeometry( 1, 1, 1 ), new MeshBasicMaterial( { side: 2 } ) ); mesh.updateMatrixWorld( true );
		const rc = new Raycaster( new Vector3( 0.1, 0.1, 5 ), new Vector3( 0, 0, - 1 ) );
		return n => { for ( let i = 0; i < n; i ++ ) sink.v += rc.intersectObject( mesh, false ).length; };

	},
	'Mesh.raycast, box, ray misses the bounding sphere': () => {

		const mesh = new Mesh( new BoxGeometry( 1, 1, 1 ), new MeshBasicMaterial( { side: 2 } ) ); mesh.updateMatrixWorld( true );
		const rc = new Raycaster( new Vector3( 5, 5, 5 ), new Vector3( 0, 0, - 1 ) );
		return n => { for ( let i = 0; i < n; i ++ ) sink.v += rc.intersectObject( mesh, false ).length; };

	},
	'InstancedMesh.raycast, 1000 boxes, 2 hits': () => {

		const count = 1000, inst = new InstancedMesh( new BoxGeometry( 1, 1, 1 ), new MeshBasicMaterial( { side: 2 } ), count );
		const m = new Matrix4();
		for ( let i = 0; i < count; i ++ ) { m.makeTranslation( ( i % 40 ) * 1.5, Math.floor( i / 40 ) * 1.5, 0 ); inst.setMatrixAt( i, m ); }
		inst.instanceMatrix.needsUpdate = true; inst.computeBoundingSphere(); inst.updateMatrixWorld( true );
		const rc = new Raycaster( new Vector3( 3, 3, 5 ), new Vector3( 0, 0, - 1 ) );
		return n => { for ( let i = 0; i < n; i ++ ) sink.v += rc.intersectObject( inst, false ).length; };

	},
	'Line.raycast, 2 points, 1 hit': () => {

		const g = new BufferGeometry(); g.setAttribute( 'position', new BufferAttribute( new Float32Array( [ - 1, 0, 0, 1, 0, 0 ] ), 3 ) );
		const line = new Line( g, new LineBasicMaterial() ); line.updateMatrixWorld( true );
		const rc = new Raycaster( new Vector3( 0.2, 5, 0 ), new Vector3( 0, - 1, 0 ) ); rc.params.Line.threshold = 0.1;
		return n => { for ( let i = 0; i < n; i ++ ) sink.v += rc.intersectObject( line, false ).length; };

	},
	'Line.raycast, 100 points, 1 hit': () => {

		const a = new Float32Array( 300 ); for ( let i = 0; i < 100; i ++ ) { a[ i * 3 ] = i * 0.1; a[ i * 3 + 1 ] = Math.sin( i * 0.1 ); }
		const g = new BufferGeometry(); g.setAttribute( 'position', new BufferAttribute( a, 3 ) );
		const line = new Line( g, new LineBasicMaterial() ); line.updateMatrixWorld( true );
		const rc = new Raycaster( new Vector3( 5.02, 5, 0 ), new Vector3( 0, - 1, 0 ) ); rc.params.Line.threshold = 0.1;
		return n => { for ( let i = 0; i < n; i ++ ) sink.v += rc.intersectObject( line, false ).length; };

	},
	'Points.raycast, 1 point, 1 hit': () => {

		const g = new BufferGeometry(); g.setAttribute( 'position', new BufferAttribute( new Float32Array( [ 0, 0, 0 ] ), 3 ) );
		const pts = new Points( g, new PointsMaterial() ); pts.updateMatrixWorld( true );
		const rc = new Raycaster( new Vector3( 0.01, 0.01, 5 ), new Vector3( 0, 0, - 1 ) ); rc.params.Points.threshold = 0.5;
		return n => { for ( let i = 0; i < n; i ++ ) sink.v += rc.intersectObject( pts, false ).length; };

	},
	'Points.raycast, 100 points, 1 hit': () => {

		const a = new Float32Array( 300 ); for ( let i = 0; i < 100; i ++ ) { a[ i * 3 ] = i * 0.1; a[ i * 3 + 1 ] = Math.sin( i * 0.1 ); }
		const g = new BufferGeometry(); g.setAttribute( 'position', new BufferAttribute( a, 3 ) );
		const pts = new Points( g, new PointsMaterial() ); pts.updateMatrixWorld( true );
		const rc = new Raycaster( new Vector3( 5.0, 0.5, 5 ), new Vector3( 0, 0, - 1 ) ); rc.params.Points.threshold = 0.5;
		return n => { for ( let i = 0; i < n; i ++ ) sink.v += rc.intersectObject( pts, false ).length; };

	},

};

if ( key === '--list' ) { console.log( Object.keys( OPS ).join( '\n' ) ); process.exit( 0 ); }

const run = OPS[ key ]();
const tm = k => { const t0 = performance.now(); run( k ); return performance.now() - t0; };
for ( let i = 0; i < 3; i ++ ) tm( 1 );
let n = 1, t = tm( n );
while ( t < 25 && n < 4e7 ) { n *= 2; t = tm( n ); }
tm( n );
const samples = []; for ( let i = 0; i < 9; i ++ ) samples.push( tm( n ) / n );
samples.sort( ( a, b ) => a - b );
const rec = { key, mode, nsPerCall: + ( samples[ 4 ] * 1e6 ).toFixed( 2 ), spread: + ( ( samples[ 8 ] - samples[ 0 ] ) / samples[ 4 ] ).toFixed( 3 ), n };
appendFileSync( outFile, JSON.stringify( rec ) + '\n' );

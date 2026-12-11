import { LoaderUtils } from '../../../../src/loaders/LoaderUtils.js';

export default QUnit.module( 'Loaders', () => {

	QUnit.module( 'LoaderUtils', () => {

		// STATIC

		QUnit.test( 'extractUrlBase', ( assert ) => {

			assert.equal( '/path/to/', LoaderUtils.extractUrlBase( '/path/to/model.glb' ) );
			assert.equal( './', LoaderUtils.extractUrlBase( 'model.glb' ) );
			assert.equal( '/', LoaderUtils.extractUrlBase( '/model.glb' ) );

		} );

		QUnit.test( 'resolveURL', ( assert ) => {

			const path = 'https://example.com/assets/';

			assert.strictEqual( LoaderUtils.resolveURL( 'model.bin', path ), 'https://example.com/assets/model.bin', 'relative URL' );
			assert.strictEqual( LoaderUtils.resolveURL( '/other/model.bin', path ), 'https://example.com/other/model.bin', 'host relative URL' );
			assert.strictEqual( LoaderUtils.resolveURL( 'https://other.com/a.bin', path ), 'https://other.com/a.bin', 'absolute URL' );
			assert.strictEqual( LoaderUtils.resolveURL( '//other.com/a.bin', path ), '//other.com/a.bin', 'protocol relative URL' );
			assert.strictEqual( LoaderUtils.resolveURL( 'blob:https://example.com/1-2', path ), 'blob:https://example.com/1-2', 'blob URL' );
			assert.strictEqual( LoaderUtils.resolveURL( '', path ), '', 'empty URL' );
			assert.strictEqual( LoaderUtils.resolveURL( null, path ), '', 'invalid URL' );
			assert.strictEqual( LoaderUtils.resolveURL( 5, path ), '', 'URL that is not a string' );

			assert.strictEqual( LoaderUtils.resolveURL( 'data:image/png;base64,AAAA', path ), 'data:image/png;base64,AAAA', 'data URI' );
			assert.strictEqual( LoaderUtils.resolveURL( 'DATA:text/plain,a', path ), 'DATA:text/plain,a', 'data URI is not case sensitive' );
			assert.strictEqual( LoaderUtils.resolveURL( 'data:,', path ), 'data:,', 'the smallest data URI' );
			assert.strictEqual( LoaderUtils.resolveURL( 'data:text/plain;base64', path ), path + 'data:text/plain;base64', 'data URI without comma is relative' );
			assert.strictEqual( LoaderUtils.resolveURL( 'data:', path ), path + 'data:', 'data: is relative' );

			// the method as it was: the data URI is a regular expression, where . does not match a line terminator
			function reference( url, path ) {

				if ( typeof url !== 'string' || url === '' ) return '';

				if ( /^https?:\/\//i.test( path ) && /^\//.test( url ) ) {

					path = path.replace( /(^https?:\/\/[^\/]+).*/i, '$1' );

				}

				if ( /^(https?:)?\/\//i.test( url ) ) return url;

				if ( /^data:.*,.*$/i.test( url ) ) return url;

				if ( /^blob:.*$/i.test( url ) ) return url;

				return path + url;

			}

			const terminators = [ '\n', '\r', String.fromCharCode( 0x2028 ), String.fromCharCode( 0x2029 ) ];
			const others = [ '\v', '\f', '\t', '\0', ' ', String.fromCharCode( 0x85 ), String.fromCharCode( 0xa0 ), String.fromCharCode( 0xfeff ) ]; // no line terminators
			const bases = [ 'data:,', 'data:a,b', 'data:a,', 'data:,b', 'data:a;base64,AAAA', 'data:a', 'data:', 'data', 'dat:,', ' data:,', 'DATA:a,b', 'Data:a,b,c', 'data:a,b,', 'blob:x', 'blob:', 'http://h/x', '//h/x', '/x', 'x', 'a,b', ',' ];
			const paths = [ '', 'p/', 'http://h/p/', 'https://h:8080/a/b/' ];

			let compared = 0;
			const different = [];

			for ( const base of bases ) {

				const urls = [ base ];

				// every line terminator, and every other character that could be taken for one, at every position
				for ( const character of terminators.concat( others ) ) {

					for ( let i = 0; i <= base.length; i ++ ) urls.push( base.slice( 0, i ) + character + base.slice( i ) );

				}

				for ( const url of urls ) {

					for ( const path of paths ) {

						compared ++;

						if ( LoaderUtils.resolveURL( url, path ) !== reference( url, path ) ) different.push( JSON.stringify( url ) + ' + ' + JSON.stringify( path ) );

					}

				}

			}

			assert.deepEqual( different, [], 'the same result as the regular expressions for ' + compared + ' URLs' );

			assert.strictEqual( LoaderUtils.resolveURL( 'data:a,b\vc\fd\te', path ), 'data:a,b\vc\fd\te', 'data URI with a vertical tab, a form feed and a tab' );
			assert.strictEqual( LoaderUtils.resolveURL( 'data:a,b\nc', path ), path + 'data:a,b\nc', 'data URI with a line feed is relative' );

			// the payload of an embedded buffer is large, a line terminator at its end is found
			const payload = 'data:application/octet-stream;base64,' + 'QUJD'.repeat( 25000 );

			assert.strictEqual( LoaderUtils.resolveURL( payload, path ), payload, 'large data URI' );
			assert.strictEqual( LoaderUtils.resolveURL( payload + '\n', path ), path + payload + '\n', 'large data URI with a line terminator at its end' );
			assert.strictEqual( LoaderUtils.resolveURL( payload + terminators[ 3 ] + 'QUJD', path ), path + payload + terminators[ 3 ] + 'QUJD', 'large data URI with a line terminator inside' );

		} );

	} );

} );

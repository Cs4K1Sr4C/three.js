import { FileLoader } from '../../../../src/loaders/FileLoader.js';

import { Loader } from '../../../../src/loaders/Loader.js';

export default QUnit.module( 'Loaders', () => {

	QUnit.module( 'FileLoader', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new FileLoader();
			assert.strictEqual(
				object instanceof Loader, true,
				'FileLoader extends from Loader'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new FileLoader();
			assert.ok( object, 'Can instantiate a FileLoader.' );

		} );

		// PUBLIC
		QUnit.test( 'load: a URL that cannot be requested throws every time', ( assert ) => {

			// The URL was registered as loading before the request was created. After the first error the next
			// load() of the same URL returned without a result or an error because it waited for the failed one.
			const loader = new FileLoader();
			let called = 0;
			const callback = () => called ++;

			for ( let i = 0; i < 3; i ++ ) {

				let error = null;

				try {

					loader.load( 'http://', callback, undefined, callback );

				} catch ( e ) {

					error = e;

				}

				assert.notStrictEqual( error, null, 'Call ' + i + ': load() throws for the URL that cannot be parsed.' );

			}

			assert.strictEqual( called, 0, 'No callback is called.' );

		} );

	} );

} );

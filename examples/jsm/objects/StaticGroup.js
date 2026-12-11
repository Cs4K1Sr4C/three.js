import { Group } from 'three';

/**
 * A group that leaves its descendants alone while they cannot have changed.
 *
 * {@link Object3D#updateMatrixWorld} and {@link Object3D#updateWorldMatrix} (with `updateChildren` set to `true`) do
 * not visit the descendants of a static group, unless the world matrix of the group is recomputed in the same call.
 * That is the case when `force` is set, when an ancestor has changed and when {@link Object3D#matrixWorldNeedsUpdate}
 * of the group is `true`. A branch of the scene that does not move then costs nothing per frame, instead of a visit,
 * a local and a world matrix per descendant.
 *
 * The app is responsible for the branch: a changed transformation of a descendant and a descendant that is added or
 * removed take effect after {@link Object3D#matrixWorldNeedsUpdate} of the group is set to `true`, which updates the
 * whole branch once. Where static groups are nested, set it on the outermost. Cameras, lights and bones in the branch
 * are not updated in between either.
 *
 * An update that does not visit the descendants, like the one of the ancestors in {@link Object3D#getWorldPosition},
 * leaves {@link Object3D#matrixWorldNeedsUpdate} of the group set, so that the next update of the scene still visits
 * them.
 *
 * Updating the local matrix marks the world matrix as outdated, so the group and the ancestors that do not move (the
 * scene included) need {@link Object3D#matrixAutoUpdate} set to `false` for the branch to be left alone. Otherwise the
 * branch is updated every frame, as with a {@link Group}.
 *
 * Everything that is not skipped is done by {@link Object3D}, so the objects that are not static groups run the same
 * code as without this addon. The {@link ObjectLoader} does not create static groups, it loads them as 3D objects.
 *
 * ```js
 * const city = new StaticGroup();
 * city.add( ...buildings );
 * city.matrixAutoUpdate = false;
 *
 * scene.add( city );
 * scene.matrixAutoUpdate = false;
 *
 * // after a building has been changed, added or removed:
 * city.matrixWorldNeedsUpdate = true;
 * ```
 *
 * @augments Group
 * @three_import import { StaticGroup } from 'three/addons/objects/StaticGroup.js';
 */
class StaticGroup extends Group {

	/**
	 * Constructs a new static group.
	 */
	constructor() {

		super();

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isStaticGroup = true;

		this.type = 'StaticGroup';

	}

	/**
	 * Updates the transformation matrix in world space of this group. The descendants are only updated when the world
	 * matrix of this group is recomputed.
	 *
	 * @param {boolean} [force=false] - When set to `true`, a recomputation of world matrices is forced even
	 * when {@link Object3D#matrixWorldNeedsUpdate} is `false`.
	 */
	updateMatrixWorld( force ) {

		// the branch is left alone unless the world matrix of this group is recomputed, which is the case when the
		// local matrix is updated, when the world matrix is marked and when the update is forced

		if ( force || this.matrixAutoUpdate || this.matrixWorldNeedsUpdate ) super.updateMatrixWorld( force );

	}

	/**
	 * An alternative version of {@link StaticGroup#updateMatrixWorld} with more control over the
	 * update of ancestor and descendant nodes.
	 *
	 * @param {boolean} [updateParents=false] Whether ancestor nodes should be updated or not.
	 * @param {boolean} [updateChildren=false] Whether descendant nodes should be updated or not.
	 * @param {boolean} [force=false] - When set to `true`, a recomputation of world matrices is forced even
	 * when {@link Object3D#matrixWorldNeedsUpdate} is `false`.
	 * @return {boolean} Whether the world matrix has changed or not.
	 */
	updateWorldMatrix( updateParents, updateChildren, force = false ) {

		// this group and its ancestors

		force = super.updateWorldMatrix( updateParents, false, force );

		// the descendants, unless the world matrix of this group has not changed

		if ( force ) {

			if ( updateChildren === true ) {

				const children = this.children;

				for ( let i = 0, l = children.length; i < l; i ++ ) {

					children[ i ].updateWorldMatrix( false, true, true );

				}

			} else {

				// the mark stays until the descendants have been visited

				this.matrixWorldNeedsUpdate = true;

			}

		}

		return force;

	}

}

export { StaticGroup };

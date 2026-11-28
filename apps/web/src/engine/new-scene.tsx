/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// A project's first scene, and the assets that started it. Dropping media
// into a project that has no scene to put it in makes one around it rather
// than leaving the clips loose at the root, which is what `insertAsset`
// would otherwise do. The canvas and the timeline share this; they differ
// only in where the new scene should end up on screen.

import { Scene as SceneElement, SolidPaint } from '@diffusionstudio/reconciler';
import { ChildOf, Computed, focusRect, getActiveEntity, getCameraMatrix, getNextName, Position, Root, Scene as SceneTrait, Source } from '@diffusionstudio/runtime';
import { authoredElement } from '@diffusionstudio/reconciler';

import { getDocumentEditor } from './editor';
import { AUDIO_SIZE, insertAsset } from './insert-asset';

import type { Asset } from '@diffusionstudio/assets';
import type { Rect } from '@diffusionstudio/runtime';
import type { Entity, World } from 'koota';

export interface Size {
	width: number;
	height: number;
}

/** The format a new scene gets when nothing going into it brings one. */
export const DEFAULT_SCENE_FORMAT: Size = { width: 1920, height: 1080 };

export interface NewSceneOptions {
	/** The scene's name; the next free "Scene N" by default. */
	name?: string;
	/** The format to fall back to when no asset has one of its own. */
	format?: Size;
	/**
	 * Brings the new scene into view, given the rect it occupies in world
	 * space. The camera is framed on it by default; the canvas placeholder
	 * puts it exactly where the placeholder was instead.
	 */
	focus?: (rect: Rect) => void;
	/** Where on the timeline the assets start, in seconds; the playhead by default. */
	start?: number;
}

/**
 * Adds the project's first scene, of `format`, centered on the world origin,
 * makes it the active one, and brings it into view. Returns the scene, or
 * null when there is no project for it to be written under.
 */
export function createScene(world: World, format: Size, options: NewSceneOptions = {}): Entity | null {
	const root = world.get(Root)!;
	if (!root.get(Source)?.value) return null;

	const editor = getDocumentEditor(world);
	const rect: Rect = { x: Math.round(-format.width / 2), y: Math.round(-format.height / 2), ...format };
	const name = options.name ?? getNextName(world, 'Scene');

	// The camera moves first, so the scene is in view the moment it exists.
	(options.focus ?? ((target: Rect) => focusRect(world, target)))(rect);
	editor.reportEdit(root, 'camera', getCameraMatrix(world));

	const [scene] = editor.insertElement(root, () => (
		<SceneElement name={name} x={rect.x} y={rect.y} width={rect.width} height={rect.height}>
			<SolidPaint color="#000000" />
		</SceneElement>
	));
	if (!scene) return null;

	editor.activate(scene);
	return scene;
}

/**
 * Puts `assets` in a scene of their own and selects them. The scene's format
 * is the last asset that has a size of its own — that one fills the scene
 * exactly, and the rest are centered in it; a drop of nothing but audio or a
 * transcript falls back to `options.format`. Returns the scene, or null when
 * there is nothing to insert into.
 */
export function insertAssetsInNewScene(
	world: World,
	assets: ReadonlyArray<Asset>,
	options: NewSceneOptions = {},
): Entity | null {
	const sized = assets.findLast(hasSize);
	const format = sized ? sizeOf(sized) : options.format ?? DEFAULT_SCENE_FORMAT;

	const scene = createScene(world, format, options);
	if (!scene) return null;

	const inserted: Entity[] = [];
	for (const asset of assets) {
		const size = hasSize(asset) ? sizeOf(asset) : AUDIO_SIZE;
		const entity = insertAsset(world, asset, {
			parent: scene,
			// The scene is new, so its computed bounds are not there to center
			// against yet: the format is what it will measure.
			x: (format.width - size.width) / 2,
			y: (format.height - size.height) / 2,
			start: options.start,
		});
		if (entity) inserted.push(entity);
	}

	getDocumentEditor(world).select(inserted.length ? inserted : scene);
	return scene;
}

/** Assets that bring a format with them; the rest are laid out inside one. */
export const hasSize = (asset: Asset): asset is Extract<Asset, Size> => 'width' in asset && 'height' in asset;

export const sizeOf = (asset: Extract<Asset, Size>): Size => ({
	width: Math.round(asset.width),
	height: Math.round(asset.height),
});

/** The gap between a scene and the next one Cutcrow lays out beside it, in document units. */
const SCENE_GAP = 120;

/** A scene's box in the document: its authored position and size, else what it measures. */
function sceneRect(scene: Entity): Rect {
	const props = (authoredElement(scene)?.props ?? {}) as Record<string, unknown>;
	const num = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
	const position = scene.get(Position);
	const computed = scene.get(Computed);
	return {
		x: num(props.x, position?.x ?? 0),
		y: num(props.y, position?.y ?? 0),
		width: num(props.width, computed?.width || DEFAULT_SCENE_FORMAT.width),
		height: num(props.height, computed?.height || DEFAULT_SCENE_FORMAT.height),
	};
}

/**
 * Cutcrow: an image an agent made, in a scene of its own and of its size, to the right of the
 * scenes the project has (lined up with their tops). The scene that was active stays active and
 * the camera stays where it is. Returns the new scene, or null when there's nowhere to write it.
 */
export function insertImageSceneBeside(world: World, asset: Asset, name?: string): Entity | null {
	if (!hasSize(asset)) return null;
	const root = world.get(Root)!;
	if (!root.get(Source)?.value) return null;

	const format = sizeOf(asset);
	const rects = [...world.query(SceneTrait, ChildOf(root))].map(sceneRect);
	const x = rects.length ? Math.max(...rects.map((r) => r.x + r.width)) + SCENE_GAP : Math.round(-format.width / 2);
	const y = rects.length ? rects[0]!.y : Math.round(-format.height / 2);

	const editor = getDocumentEditor(world);
	const [scene] = editor.insertElement(root, () => (
		<SceneElement name={name ?? getNextName(world, 'Scene')} x={x} y={y} width={format.width} height={format.height}>
			<SolidPaint color="#000000" />
		</SceneElement>
	));
	if (!scene) return null;
	insertAsset(world, asset, { parent: scene, x: 0, y: 0, start: 0 });
	// The project's first scene: it becomes the one being worked on, in view.
	if (rects.length === 0 || !getActiveEntity(world)) {
		editor.activate(scene);
		focusRect(world, { x, y, ...format });
	}
	return scene;
}

/** Brings a scene into view. */
export function showScene(world: World, scene: Entity): void {
	focusRect(world, sceneRect(scene));
}

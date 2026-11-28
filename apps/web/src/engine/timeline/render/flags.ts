/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow's flags on the ruler: a small flag at each one in the scene the timeline shows, with
// a faint line down through the rows (see lib/project-notes.ts).

import { RULER_HEIGHT } from '../config';
import { framesToPixels, getFrameRate, getResolution, getScrollX } from '../view';
import { currentFlags, sceneKey } from '@/lib/project-notes';
import { ACCENT_COLOR } from '@/lib/appearance';

import type { Entity, World } from 'koota';
import type { TimelineSurfaceState } from '../surface';

export function renderFlags(world: World, scene: Entity, surface: TimelineSurfaceState): void {
	const { ctx, canvas } = surface;
	if (!ctx || !canvas || currentFlags.length === 0) return;
	const key = sceneKey(scene);
	const here = currentFlags.filter((flag) => flag.scene === key);
	if (here.length === 0) return;

	const fps = getFrameRate(world);
	const scrollX = getScrollX(world, scene);
	const resolution = getResolution(world, scene);

	ctx.save();
	ctx.translate(-(scrollX * resolution), 0);
	for (const flag of here) {
		const x = Math.round(framesToPixels(flag.time * fps, resolution)) + 0.5;
		if (!surface.minimized) {
			ctx.strokeStyle = ACCENT_COLOR;
			ctx.globalAlpha = 0.35;
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.moveTo(x, RULER_HEIGHT);
			ctx.lineTo(x, canvas.height);
			ctx.stroke();
			ctx.globalAlpha = 1;
		}
		// The flag: a pole and a pennant, in the ruler.
		ctx.fillStyle = ACCENT_COLOR;
		ctx.fillRect(x - 0.5, 4, 1.5, RULER_HEIGHT - 6);
		ctx.beginPath();
		ctx.moveTo(x + 1, 4);
		ctx.lineTo(x + 9, 7.5);
		ctx.lineTo(x + 1, 11);
		ctx.closePath();
		ctx.fill();
	}
	ctx.restore();
}

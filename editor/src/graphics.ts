// SPDX-License-Identifier: LicenseRef-MITNC-1.1
// Rights-Reserved: TDM reserved under EU 2019/790 Art. 4(3), subject to LICENSE

// Finds out how fast the computer draws, and draws fewer pixels while something moves if it is slow.

/** Whether the name of the graphics card belongs to a program that draws with the processor. */
export function isSoftware(renderer: string): boolean {
  return /swiftshader|basic render|llvmpipe|softpipe|swrast|software/i.test(renderer);
}

export function rendererName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  return String((info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || "");
}

const SHARES = [1, 0.75, 0.55];
/** Pictures to look at before something is decided. */
const SAMPLE = 10;
/** Milliseconds between two pictures from which on movement looks jerky. */
const SLOW = 24;
/** So long nothing is tried again after fewer pixels did not help. */
const GIVE_UP = 30_000;

const middle = (list: number[]): number => [...list].sort((a, b) => a - b)[list.length >> 1];

/** Decides with how many pixels to draw while something moves. */
export class Pace {
  /** Pictures come slowly at the moment, for whatever reason. */
  slow = false;
  private level = 0;
  private moving = false;
  private gaps: number[] = [];
  private works: number[] = [];
  private before = 0;
  private quietUntil = 0;

  /** Share of the full resolution, to each side. */
  get share(): number {
    return this.moving ? SHARES[this.level] : 1;
  }

  /** A picture follows another one: milliseconds between them, and how many of them the page itself worked. */
  picture(gap: number, work: number, now: number): void {
    this.moving = true;
    this.gaps.push(gap);
    this.works.push(work);
    if (this.gaps.length < SAMPLE) return;
    const [typical, own] = [middle(this.gaps), middle(this.works)];
    this.gaps = [];
    this.works = [];
    this.slow = typical > SLOW;
    if (this.before) {
      // Did fewer pixels help? A display that only shows 30 pictures a second stays as it is.
      const helped = typical < this.before * 0.88;
      this.before = 0;
      if (!helped) {
        this.level--;
        this.quietUntil = now + GIVE_UP;
        return;
      }
    }
    if (this.slow && own < typical * 0.6 && this.level < SHARES.length - 1 && now >= this.quietUntil) {
      this.before = typical;
      this.level++;
    }
  }

  /** Nothing moves any more. Returns whether the picture has to be drawn again, with all pixels. */
  rest(): boolean {
    const lowered = this.share < 1;
    this.moving = false;
    this.gaps = [];
    this.works = [];
    // A trial that was cut short says nothing.
    if (this.before) this.level--;
    this.before = 0;
    this.slow = false;
    return lowered;
  }
}

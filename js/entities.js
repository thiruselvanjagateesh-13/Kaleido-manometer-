(() => {
  const { ENEMY_TYPES, SPECTRUM, TILE_SIZE } = window.KM.Constants;

  class Enemy {
    constructor(kind, hpScale, shieldMask, pathPoints) {
      const def = ENEMY_TYPES[kind];
      this.kind = kind;
      this.name = def.name;
      this.maxHp = Math.round(def.hp * hpScale);
      this.hp = this.maxHp;
      this.baseSpeed = def.speed;
      this.reward = def.reward;
      this.radius = def.radius;
      this.bodyColor = def.color;
      this.shape = def.shape;
      this.shieldMask = shieldMask || 0;

      this.path = pathPoints; // array of {x, y} pixel centers
      this.segIdx = 0;
      this.x = pathPoints[0].x;
      this.y = pathPoints[0].y;
      this.distTraveled = 0;
      this.angle = 0;
      this.spin = 0;

      // Status effects
      this.burnTimer = 0;
      this.burnDps = 0;
      this.slowTimer = 0;
      this.slowFactor = 1.0;
      this.shatterTimer = 0; // increases damage taken by +25%
      this.dead = false;
      this.reachedCore = false;
    }

    applyDamage(amount, colorMask) {
      if (this.dead) return 0;

      let mult = 1.0;
      // Chromatic shield affinity:
      // - Prismatic (7) hits any shielded foe for 1.75x, unshielded 1.3x
      // - Exact shield match or superset deals 1.5x
      // - Wrong non-neutral color on shielded foe deals 0.85x
      if (colorMask === 7) {
        mult = this.shieldMask > 0 ? 1.75 : 1.3;
      } else if (this.shieldMask > 0) {
        if ((colorMask & this.shieldMask) === this.shieldMask) {
          mult = 1.5;
        } else if (colorMask > 0 && (colorMask & this.shieldMask) > 0) {
          mult = 1.2;
        } else if (colorMask === 0) {
          mult = 0.9;
        } else {
          mult = 0.82;
        }
      }

      if (this.shatterTimer > 0) {
        mult *= 1.25;
      }

      const finalDmg = Math.max(1, Math.round(amount * mult));
      this.hp -= finalDmg;
      if (this.hp <= 0) {
        this.hp = 0;
        this.dead = true;
      }
      return finalDmg;
    }

    applyChromaticEffect(colorMask, potency = 1.0) {
      if (colorMask === 0) return;
      const spec = SPECTRUM[colorMask];
      if (!spec) return;

      const eff = spec.effect;
      if (eff.includes('burn') || eff === 'prismatic') {
        this.burnTimer = Math.max(this.burnTimer, 3.0);
        this.burnDps = Math.max(this.burnDps, 9 * potency);
      }
      if (eff.includes('slow') || eff === 'prismatic') {
        this.slowTimer = Math.max(this.slowTimer, 2.5);
        this.slowFactor = Math.min(this.slowFactor, eff === 'prismatic' ? 0.55 : 0.62);
      }
      if (eff.includes('shatter') || eff === 'prismatic') {
        this.shatterTimer = Math.max(this.shatterTimer, 3.2);
      }
    }

    update(dt, onDamage) {
      if (this.dead || this.reachedCore) return;

      this.spin += dt * 2.4;

      if (this.burnTimer > 0) {
        this.burnTimer -= dt;
        const tickDmg = this.burnDps * dt;
        this.hp -= tickDmg;
        if (this.hp <= 0) {
          this.hp = 0;
          this.dead = true;
          return;
        }
      }

      if (this.slowTimer > 0) {
        this.slowTimer -= dt;
        if (this.slowTimer <= 0) this.slowFactor = 1.0;
      }
      if (this.shatterTimer > 0) {
        this.shatterTimer -= dt;
      }

      const spd = this.baseSpeed * this.slowFactor;
      let moveLeft = spd * dt;

      while (moveLeft > 0 && this.segIdx < this.path.length - 1) {
        const target = this.path[this.segIdx + 1];
        const dx = target.x - this.x;
        const dy = target.y - this.y;
        const dist = Math.hypot(dx, dy);

        if (dist <= moveLeft) {
          this.x = target.x;
          this.y = target.y;
          this.distTraveled += dist;
          moveLeft -= dist;
          this.segIdx++;
        } else {
          this.angle = Math.atan2(dy, dx);
          this.x += (dx / dist) * moveLeft;
          this.y += (dy / dist) * moveLeft;
          this.distTraveled += moveLeft;
          moveLeft = 0;
        }
      }

      if (this.segIdx >= this.path.length - 1) {
        this.reachedCore = true;
      }
    }
  }

  class Projectile {
    constructor(opts) {
      this.x = opts.x;
      this.y = opts.y;
      this.target = opts.target;
      this.tx = opts.target.x;
      this.ty = opts.target.y;
      this.speed = opts.speed || 420;
      this.damage = opts.damage;
      this.colorMask = opts.colorMask || 0;
      this.potency = opts.potency || 1.0;
      this.splashRadius = opts.splashRadius || 0; // in pixels
      this.kind = opts.kind || 'bolt';
      this.dead = false;
      this.trail = [];
    }

    update(dt, enemies, spawnParticles, spawnText) {
      if (this.dead) return;
      if (this.target && !this.target.dead && !this.target.reachedCore) {
        this.tx = this.target.x;
        this.ty = this.target.y;
      }

      this.trail.push({ x: this.x, y: this.y });
      if (this.trail.length > 6) this.trail.shift();

      const dx = this.tx - this.x;
      const dy = this.ty - this.y;
      const dist = Math.hypot(dx, dy);
      const step = this.speed * dt;

      if (dist <= step + 6) {
        this.x = this.tx;
        this.y = this.ty;
        this.hit(enemies, spawnParticles, spawnText);
        this.dead = true;
      } else {
        this.x += (dx / dist) * step;
        this.y += (dy / dist) * step;
      }
    }

    hit(enemies, spawnParticles, spawnText) {
      const spec = SPECTRUM[this.colorMask] || SPECTRUM[0];
      if (this.splashRadius > 0) {
        spawnParticles(this.x, this.y, spec.hex, 16, 110);
        for (const e of enemies) {
          if (e.dead || e.reachedCore) continue;
          const d = Math.hypot(e.x - this.x, e.y - this.y);
          if (d <= this.splashRadius) {
            const falloff = 1 - (d / this.splashRadius) * 0.35;
            const dealt = e.applyDamage(this.damage * falloff, this.colorMask);
            e.applyChromaticEffect(this.colorMask, this.potency);
            if (dealt > 0 && d < TILE_SIZE * 0.6) {
              spawnText(e.x, e.y - 12, `-${dealt}`, spec.hex);
            }
          }
        }
      } else if (this.target && !this.target.dead && !this.target.reachedCore) {
        const dealt = this.target.applyDamage(this.damage, this.colorMask);
        this.target.applyChromaticEffect(this.colorMask, this.potency);
        spawnParticles(this.x, this.y, spec.hex, 7, 65);
        if (dealt > 0) {
          spawnText(this.target.x, this.target.y - 14, `-${dealt}`, spec.hex);
        }
      }
    }
  }

  window.KM = window.KM || {};
  window.KM.Entities = {
    Enemy,
    Projectile,
  };
})();

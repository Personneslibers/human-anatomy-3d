/**
 * compare.ts —— 前后对比：保存基准快照，左当前 / 右基准 双模型并排。
 * v3：基准为真实解剖网格的独立实例（共享几何体，独立参数变换）。
 */

import * as THREE from 'three';
import { AnatomyModel, AnatomyTemplate } from './anatomyModel';
import { makeTextSprite } from './textSprite';
import { SceneManager } from './scene';
import { BodyParams, cloneParams, defaultParams, baselineSummary } from './params';

const OFFSET_X = 0.8;

export class CompareManager {
  readonly baselineModel: AnatomyModel;

  private current: AnatomyModel;
  private baseline: BodyParams | null = null;
  private titleCurrent: THREE.Sprite;
  private titleBaseline: THREE.Sprite;

  constructor(current: AnatomyModel, scene: SceneManager, template: AnatomyTemplate) {
    this.current = current;

    this.baselineModel = new AnatomyModel(template, defaultParams());
    this.baselineModel.group.visible = false;
    scene.scene.add(this.baselineModel.group);

    this.titleCurrent = makeTextSprite('当前模型', {
      bg: 'rgba(24,84,48,0.85)',
      border: 'rgba(120,220,150,0.75)',
      worldWidth: 0.42,
    });
    this.titleBaseline = makeTextSprite('基准模型', {
      bg: 'rgba(28,58,110,0.85)',
      border: 'rgba(120,170,255,0.75)',
      worldWidth: 0.42,
    });
    this.titleCurrent.visible = false;
    this.titleBaseline.visible = false;
    scene.scene.add(this.titleCurrent);
    scene.scene.add(this.titleBaseline);
  }

  get active(): boolean {
    return this.baseline !== null;
  }

  save(p: BodyParams): void {
    this.baseline = cloneParams(p);
    this.baselineModel.setParams(this.baseline, true);
    this.baselineModel.setX(OFFSET_X, true);
    this.baselineModel.group.visible = true;
    this.titleCurrent.visible = true;
    this.titleBaseline.visible = true;
  }

  clear(): void {
    this.baseline = null;
    this.baselineModel.group.visible = false;
    this.titleCurrent.visible = false;
    this.titleBaseline.visible = false;
  }

  summary(currentParams: BodyParams): string | null {
    return this.baseline ? baselineSummary(this.baseline, currentParams) : null;
  }

  update(dt: number): void {
    this.current.setX(this.active ? -OFFSET_X : 0);
    this.baselineModel.update(dt);

    if (this.active) {
      const hc = this.current.params.height / 100;
      const hb = this.baseline!.height / 100;
      this.titleCurrent.position.set(this.current.group.position.x, hc + 0.16, 0);
      this.titleBaseline.position.set(this.baselineModel.group.position.x, hb + 0.16, 0);
    }
  }
}

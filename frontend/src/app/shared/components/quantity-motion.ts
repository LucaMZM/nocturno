import { Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild } from '@angular/core';
import { euro } from '../utils/format';

@Component({
  selector: 'app-rolling-value',
  template: `<span #previous class="previous" aria-hidden="true">{{ previousLabel }}</span><span #current>{{ format(value) }}</span>`,
  styles: [`
    :host { position:relative; display:inline-grid; overflow:hidden; vertical-align:middle;
      line-height:1.25; font-variant-numeric:tabular-nums; white-space:nowrap; }
    span { grid-area:1 / 1; }
    .previous { visibility:hidden; pointer-events:none; }
  `],
})
export class QuantityMotion implements OnChanges, OnDestroy {
  @Input({ required: true }) value!: number;
  @Input() money = false;
  @ViewChild('previous', { static: true }) previous!: ElementRef<HTMLElement>;
  @ViewChild('current', { static: true }) current!: ElementRef<HTMLElement>;
  previousLabel = '';
  private animations: Animation[] = [];
  format(value: number) { return this.money ? euro(value / 100) : String(value); }
  ngOnChanges(changes: SimpleChanges) {
    const change = changes['value'];
    if (!change || change.firstChange) return;
    this.stop();
    this.previousLabel = this.format(change.previousValue);
    if (typeof matchMedia === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const travel = this.value > change.previousValue ? 100 : -100;
    const timing = { duration: 285, easing: 'cubic-bezier(.22,.78,.22,1)' };
    this.animations = [
      this.previous.nativeElement.animate([
        { visibility: 'visible', transform: 'translateY(0)', opacity: 1 },
        { visibility: 'visible', transform: `translateY(${-travel}%)`, opacity: 0 },
      ], timing),
      this.current.nativeElement.animate([
        { transform: `translateY(${travel}%)`, opacity: 0.2 },
        { transform: 'translateY(0)', opacity: 1 },
      ], timing),
    ];
  }
  private stop() { this.animations.forEach(animation => animation.cancel()); this.animations = []; }
  ngOnDestroy() { this.stop(); }
}

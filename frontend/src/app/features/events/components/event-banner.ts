import { EventPhoto } from '../../../shared/components/event-photo';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EventPreview } from '../../../core/models/domain.model';

@Component({
  selector: 'app-event-banner',
  imports: [EventPhoto, RouterLink],
  template: `
    <section [attr.aria-label]="title()">
      <h2>{{ title() }}</h2>
      @if (events().length) {
        <div class="rail">
          @for (event of events(); track event.slug) {
            <a [routerLink]="['/events', event.slug]">
              <img [eventPhoto]="event.posterUrl" [photoKey]="event.slug" alt="" loading="lazy" />
              <span><strong>{{ event.title }}</strong><small>{{ event.municipality }}</small>
                @if (event.hasEnded) { <small>Evento finalizado</small> }
                @if (event.sharedFilters; as count) { <small>{{ count }} filtros en común</small> }
              </span>
            </a>
          }
        </div>
      } @else { <p class="muted">{{ empty() }}</p> }
    </section>`,
  styles: [`
    :host{display:block;min-width:0} section{margin:2rem 0} h2{margin:0 0 .8rem}
    .rail{display:flex;gap:1rem;overflow-x:auto;padding:.3rem}
    a{flex:0 0 min(78%,17rem);display:flex;align-items:center;gap:.8rem;background:var(--surface,#171717);padding:.8rem;color:inherit}
    img{width:3.6rem;height:4.5rem;object-fit:cover} small{display:block;color:var(--text-secondary);margin-top:.3rem}
  `],
})
export class EventBanner {
  readonly title = input.required<string>();
  readonly empty = input.required<string>();
  readonly events = input.required<EventPreview[]>();
}

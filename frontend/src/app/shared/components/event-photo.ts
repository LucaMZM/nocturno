import { computed, Directive, input, signal } from '@angular/core';

const club = [27383326, 19651771, 19181702, 14925306, 7715500, 8786740, 15615075, 7715625];
const live = [34612349, 17570361, 15583331, 12265693, 167587, 1416969];
const terrace = [30592863, 32163386, 14658729];
const jazz = [30592885, 9002798];
const collections: Record<string, number[]> = {
  CLUB: club, RAVE: club, AFTER: club, CONCERT: live, FESTIVAL: live, LIVE_SESSION: live,
  ROOFTOP: terrace, BEACH_CLUB: terrace, JAZZ_CLUB: jazz,
};

export function scenePhoto(key: string, type?: string) {
  const photos = collections[type ?? ''] ?? [...club, ...live, ...terrace, ...jazz];
  let hash = 0;
  for (const char of key) hash = (Math.imul(31, hash) + char.charCodeAt(0)) >>> 0;
  const id = photos[hash % photos.length];
  return { url: '/images/nightlife/' + id + '.jpg', sourceUrl: 'https://www.pexels.com/photo/' + id + '/' };
}

export function needsPhoto(url?: string | null) {
  return !url || /^\/posters\/event-\d+\.svg$/.test(url);
}

@Directive({
  selector: 'img[eventPhoto]',
  host: { '[src]': 'src()', '(error)': 'onError()' },
})
export class EventPhoto {
  readonly eventPhoto = input<string | null | undefined>();
  readonly photoKey = input.required<string>();
  readonly photoType = input<string>();
  private readonly failed = signal<string | null>(null);
  readonly src = computed(() => {
    const url = this.eventPhoto();
    return !url || needsPhoto(url) || url === this.failed()
      ? scenePhoto(this.photoKey(), this.photoType()).url : url;
  });
  onError() { this.failed.set(this.eventPhoto() ?? null); }
}

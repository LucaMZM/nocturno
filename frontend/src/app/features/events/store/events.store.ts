import { firstValueFrom, Subject, takeUntil } from 'rxjs';
import { computed, inject, DestroyRef } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { Pagination } from '../../../core/models/api.model';
import { Event, EventPreview, EventFilters } from '../../../core/models/domain.model';
import { EventsApiService } from '../services/events-api.service';
import { toApiProblem } from '../../../shared/utils/api-error';
import {
  DEFAULT_EVENT_PAGE,
  DEFAULT_EVENT_FILTERS,
  DEFAULT_EVENT_STATUS,
  sameEventFilters,
} from '../../../shared/utils/event-filter-contract';

// List results, filters, pagination and public detail share this SignalStore.
interface EventsState {
  mostVisited: EventPreview[] | null;
  events: Event[];
  selectedEvent: Event | null;
  filters: EventFilters;
  pagination: Pagination;
  loading: boolean;
  loadingMore: boolean;
  detailLoading: boolean;
  error: string | null;
  errorCode: string | null;
  detailError: string | null;
  detailErrorCode: string | null;
  initialized: boolean;
}
const initialState: EventsState = {
  mostVisited: null,
  events: [],
  selectedEvent: null,
  filters: DEFAULT_EVENT_FILTERS,
  pagination: {
    page: DEFAULT_EVENT_PAGE,
    limit: DEFAULT_EVENT_FILTERS.limit,
    total: 0,
    totalPages: 0,
  },
  loading: false,
  loadingMore: false,
  detailLoading: false,
  error: null,
  errorCode: null,
  detailError: null,
  detailErrorCode: null,
  initialized: false,
};

export const EventsStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  // Values read by the list template; no extra mutable state for counts or empty state.
  withComputed(({ events, filters, pagination }) => ({
    hasEvents: computed(() => events().length > 0),
    totalEvents: computed(() => pagination().total),
    hasActiveFilters: computed(() => {
      const { page: _page, limit: _limit, status, sort, ...active } = filters();
      return (
        sort !== 'date' ||
        status !== DEFAULT_EVENT_STATUS ||
        Object.values(active).some((value) => value !== undefined && value !== '')
      );
    }),
  })),
  // HTTP remains in EventsApiService; request IDs protect against stale responses.
  withMethods((store, eventsApiService = inject(EventsApiService)) => {
    const cancelList = new Subject<void>();
    inject(DestroyRef).onDestroy(() => { cancelList.next(); cancelList.complete(); });
    let latestListRequestId = 0;
    let latestDetailRequestId = 0;

    /** Only the latest response may update the list after rapid filter changes. */
    async function loadEvents() {
      const requestId = ++latestListRequestId;
      cancelList.next();
      const eventFilters = store.filters();
      const isLoadingAnotherPage = eventFilters.page > DEFAULT_EVENT_PAGE;
      patchState(store, {
        mostVisited: null,
        loading: !isLoadingAnotherPage,
        loadingMore: isLoadingAnotherPage,
        error: null,
        errorCode: null,
        initialized: true,
      });
      try {
        const response = await firstValueFrom(eventsApiService.observeEvents(eventFilters).pipe(takeUntil(cancelList)));
        if (requestId !== latestListRequestId) return;
        patchState(store, {
          mostVisited: response.mostVisited ?? null,
          events: response.data,
          pagination: response.pagination,
          loading: false,
          loadingMore: false,
        });
      } catch (error) {
        if (requestId !== latestListRequestId) return;
        const problem = toApiProblem(error, 'No hemos podido cargar los eventos.');
        patchState(store, {
          error: problem.message,
          errorCode: problem.code,
          loading: false,
          loadingMore: false,
        });
      }
    }
    return {
      // List loading
      loadEvents,

      // Filter changes
      async replaceFilters(filters: EventFilters) {
        if (store.initialized() && sameEventFilters(store.filters(), filters)) return;
        patchState(store, { filters });
        await loadEvents();
      },
      async setFilters(filters: Partial<EventFilters>) {
        patchState(store, {
          filters: { ...store.filters(), ...filters, page: DEFAULT_EVENT_PAGE },
        });
        await loadEvents();
      },
      async updateFilter<K extends keyof EventFilters>(key: K, value: EventFilters[K]) {
        patchState(store, {
          filters: { ...store.filters(), [key]: value, page: DEFAULT_EVENT_PAGE },
        });
        await loadEvents();
      },
      async clearFilters() {
        patchState(store, { filters: { ...DEFAULT_EVENT_FILTERS, municipality: undefined } });
        await loadEvents();
      },
      async removeFilter(key: keyof EventFilters) {
        const value = key === 'status' ? DEFAULT_EVENT_STATUS : key === 'sort' ? 'date' : undefined;
        patchState(store, {
          filters: { ...store.filters(), [key]: value, page: DEFAULT_EVENT_PAGE },
        });
        await loadEvents();
      },

      // Pagination and order
      async setPage(page: number) {
        if (
          page < DEFAULT_EVENT_PAGE ||
          page > store.pagination().totalPages ||
          store.loading() ||
          store.loadingMore()
        )
          return;
        patchState(store, { filters: { ...store.filters(), page } });
        await loadEvents();
      },
      async setSort(sort: EventFilters['sort']) {
        patchState(store, { filters: { ...store.filters(), sort, page: DEFAULT_EVENT_PAGE } });
        await loadEvents();
      },

      // Public detail
      /** Ignore an older detail response when the user navigates to a new slug. */
      async loadEventBySlug(eventSlug: string) {
        const requestId = ++latestDetailRequestId;
        patchState(store, { selectedEvent: null, detailLoading: true, detailError: null, detailErrorCode: null });
        try {
          const eventResponse = await eventsApiService.getEventBySlug(eventSlug);
          if (requestId === latestDetailRequestId)
            patchState(store, { selectedEvent: eventResponse.data, detailLoading: false });
        } catch (error) {
          if (requestId === latestDetailRequestId) {
            const problem = toApiProblem(error, 'No hemos podido cargar este evento.');
            patchState(store, {
              detailError: problem.message,
              detailErrorCode: problem.code,
              detailLoading: false,
            });
          }
        }
      },

      // Retry
      async refreshEvents() {
        await loadEvents();
      },
    };
  }),
);

import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import {
  ApiPath,
  ApiQueryParam,
  buildApiPath,
  type ApiResponse,
  type AttendanceWeek,
  type CreateSeasonRequest,
  type ReturnWeekRequest,
  type ReviewWeekDetail,
  type ReviewWeeksResponse,
  type SaveWeekEntriesRequest,
  type Season,
  type StudentWeeksResponse,
  type UpdateSeasonRequest,
  type WeekStatus,
} from '@repa/shared';

const unwrap = <T>(source: Observable<ApiResponse<T>>) => source.pipe(map(({ data }) => data));
const weekParam = (weekNumber: number) => ({ weekNumber: String(weekNumber) });

/** A student's own weeks. */
@Injectable({ providedIn: 'root' })
export class AttendanceService {
  private readonly http = inject(HttpClient);

  weeks(seasonId?: string): Observable<StudentWeeksResponse> {
    const params: Record<string, string> = seasonId ? { [ApiQueryParam.SeasonId]: seasonId } : {};
    return unwrap(this.http.get<ApiResponse<StudentWeeksResponse>>(ApiPath.AttendanceWeeks, { params }));
  }

  week(weekNumber: number): Observable<AttendanceWeek> {
    return unwrap(this.http.get<ApiResponse<AttendanceWeek>>(buildApiPath(ApiPath.AttendanceWeek, weekParam(weekNumber))));
  }

  save(weekNumber: number, body: SaveWeekEntriesRequest): Observable<AttendanceWeek> {
    return unwrap(
      this.http.put<ApiResponse<AttendanceWeek>>(buildApiPath(ApiPath.AttendanceWeekEntries, weekParam(weekNumber)), body),
    );
  }

  submit(weekNumber: number): Observable<AttendanceWeek> {
    return unwrap(
      this.http.post<ApiResponse<AttendanceWeek>>(buildApiPath(ApiPath.AttendanceWeekSubmit, weekParam(weekNumber)), {}),
    );
  }
}

export interface ReviewQuery {
  seasonId?: string;
  weekNumber?: number;
  classNumber?: number;
  status?: WeekStatus;
}

/** Admins reviewing students' weeks. */
@Injectable({ providedIn: 'root' })
export class ReviewService {
  private readonly http = inject(HttpClient);

  list(query: ReviewQuery = {}): Observable<ReviewWeeksResponse> {
    const params: Record<string, string> = {};
    if (query.seasonId) params[ApiQueryParam.SeasonId] = query.seasonId;
    if (query.weekNumber) params[ApiQueryParam.WeekNumber] = String(query.weekNumber);
    if (query.classNumber) params[ApiQueryParam.Class] = String(query.classNumber);
    if (query.status) params[ApiQueryParam.Status] = query.status;
    return unwrap(this.http.get<ApiResponse<ReviewWeeksResponse>>(ApiPath.ReviewWeeks, { params }));
  }

  get(id: string): Observable<ReviewWeekDetail> {
    return unwrap(this.http.get<ApiResponse<ReviewWeekDetail>>(buildApiPath(ApiPath.ReviewWeek, { id })));
  }

  approve(id: string): Observable<ReviewWeekDetail> {
    return unwrap(this.http.post<ApiResponse<ReviewWeekDetail>>(buildApiPath(ApiPath.ReviewWeekApprove, { id }), {}));
  }

  sendBack(id: string, body: ReturnWeekRequest): Observable<ReviewWeekDetail> {
    return unwrap(this.http.post<ApiResponse<ReviewWeekDetail>>(buildApiPath(ApiPath.ReviewWeekReturn, { id }), body));
  }
}

/** Admin season management. */
@Injectable({ providedIn: 'root' })
export class SeasonsService {
  private readonly http = inject(HttpClient);

  list(): Observable<Season[]> {
    return unwrap(this.http.get<ApiResponse<Season[]>>(ApiPath.Seasons));
  }

  get(id: string): Observable<Season> {
    return this.list().pipe(
      map((seasons) => {
        const season = seasons.find((s) => s.id === id);
        if (!season) throw new Error('Season not found');
        return season;
      }),
    );
  }

  create(body: CreateSeasonRequest): Observable<Season> {
    return unwrap(this.http.post<ApiResponse<Season>>(ApiPath.Seasons, body));
  }

  update(id: string, body: UpdateSeasonRequest): Observable<Season> {
    return unwrap(this.http.patch<ApiResponse<Season>>(buildApiPath(ApiPath.SeasonById, { id }), body));
  }

  activate(id: string): Observable<Season> {
    return unwrap(this.http.post<ApiResponse<Season>>(buildApiPath(ApiPath.SeasonActivate, { id }), {}));
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(buildApiPath(ApiPath.SeasonById, { id }));
  }
}

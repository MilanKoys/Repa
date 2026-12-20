import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import {
  ApiPath,
  buildApiPath,
  type ApiResponse,
  type CreateUserRequest,
  type UpdateUserRequest,
  type User,
} from '@repa/shared';

/** Admin-only user management endpoints. */
@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly http = inject(HttpClient);

  list(): Observable<User[]> {
    return this.http.get<ApiResponse<User[]>>(ApiPath.Users).pipe(map(({ data }) => data));
  }

  get(id: string): Observable<User> {
    return this.http.get<ApiResponse<User>>(buildApiPath(ApiPath.UserById, { id })).pipe(map(({ data }) => data));
  }

  create(user: CreateUserRequest): Observable<User> {
    return this.http.post<ApiResponse<User>>(ApiPath.Users, user).pipe(map(({ data }) => data));
  }

  update(id: string, changes: UpdateUserRequest): Observable<User> {
    return this.http
      .patch<ApiResponse<User>>(buildApiPath(ApiPath.UserById, { id }), changes)
      .pipe(map(({ data }) => data));
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(buildApiPath(ApiPath.UserById, { id }));
  }
}

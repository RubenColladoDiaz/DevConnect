import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { apiUrl, skillmapUrl } from '../config';

export type Skillmap = {
  id: string;
  name: string;
  description: string;
  published: boolean;
  nodeCount: number;
  updatedAt: string;
};

@Injectable({ providedIn: 'root' })
export class SkillmapsService {
  private nodeURL = apiUrl;
  readonly appURL = skillmapUrl;

  constructor(private http: HttpClient) {}

  getRoadmaps(username?: string): Observable<{ roadmaps: Skillmap[] }> {
    if (username) {
      return this.http.get<{ roadmaps: Skillmap[] }>(
        `${this.nodeURL}/skillmaps/users/${encodeURIComponent(username)}`,
      );
    }
    const token = localStorage.getItem('token');
    return this.http.get<{ roadmaps: Skillmap[] }>(`${this.nodeURL}/skillmaps`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  }

  roadmapUrl(id: string, publicView = false): string {
    return `${this.appURL}/roadmaps/${encodeURIComponent(id)}${publicView ? '?view=public' : ''}`;
  }
}

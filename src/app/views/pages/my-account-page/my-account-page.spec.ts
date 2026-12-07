import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, convertToParamMap, ParamMap, RouterModule } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { signal, WritableSignal } from '@angular/core';
import { AuthService } from '../../../shared/services/auth-service';
import { PostsService } from '../../../shared/services/posts-service';
import { ProjectsService } from '../../../shared/services/projects-service';
import { SkillmapsService } from '../../../shared/services/skillmaps-service';
import { UsersService } from '../../../shared/services/users-service';
import { ComponentsModule } from '../../../shared/modules/components/components-module';
import { User } from '../../../shared/types/User';
import { vi } from 'vitest';

import { MyAccountPage } from './my-account-page';

describe('MyAccountPage', () => {
  let component: MyAccountPage;
  let fixture: ComponentFixture<MyAccountPage>;
  let routeParams: BehaviorSubject<ParamMap>;
  let ownUser: WritableSignal<User>;

  beforeEach(async () => {
    routeParams = new BehaviorSubject(convertToParamMap({}));
    ownUser = signal({
      userId: 1,
      username: 'me',
      display_name: 'My account',
      bio: '',
      stack: [],
      followers: [],
      email: '',
      password: '',
      location: 'Unknown',
      status: '',
      avatar_url: '',
      created_at: '',
    });

    await TestBed.configureTestingModule({
      declarations: [MyAccountPage],
      imports: [CommonModule, ComponentsModule, FormsModule, RouterModule.forRoot([])],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { paramMap: routeParams.asObservable() },
        },
        {
          provide: AuthService,
          useValue: {
            user: ownUser,
          },
        },
        {
          provide: PostsService,
          useValue: {
            getSavedPosts: () => of({ posts: [] }),
            getLikedPosts: () => of({ posts: [] }),
            getAllInfoFromUser: (username: string) =>
              of({
                user: { ...ownUser(), username, userId: 2, display_name: 'Other account' },
                posts: [],
                likes: 0,
                comments: 0,
                followers: 0,
                reposts: [],
                views: 7,
              }),
          },
        },
        {
          provide: ProjectsService,
          useValue: {
            getProjects: () => of({ projects: [], collaborations: [] }),
            getProjectInvitations: () => of([]),
          },
        },
        {
          provide: SkillmapsService,
          useValue: {
            appURL: 'http://localhost:3001',
            getRoadmaps: () => of({ roadmaps: [] }),
            roadmapUrl: (id: string, publicView: boolean) =>
              `http://localhost:3001/roadmaps/${id}${publicView ? '?view=public' : ''}`,
          },
        },
        {
          provide: UsersService,
          useValue: {
            GetUserConnections: () => of({ followers: [], following: [] }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MyAccountPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the current account after navigating from another profile', () => {
    routeParams.next(convertToParamMap({ username: 'another-user' }));
    expect(component.user().username).toBe('another-user');

    routeParams.next(convertToParamMap({ username: 'me' }));
    expect(component.user()).toBe(ownUser());
  });

  it('loads personal maps for the owner and public maps for other profiles', () => {
    const service = TestBed.inject(SkillmapsService);
    const getRoadmaps = vi.spyOn(service, 'getRoadmaps');
    routeParams.next(convertToParamMap({ username: 'another-user' }));
    expect(getRoadmaps).toHaveBeenLastCalledWith('another-user');
    routeParams.next(convertToParamMap({ username: 'me' }));
    expect(getRoadmaps).toHaveBeenLastCalledWith(undefined);
  });

  it('opens other profiles’ maps in public view and own maps normally', () => {
    const service = TestBed.inject(SkillmapsService);
    vi.spyOn(service, 'getRoadmaps').mockReturnValue(of({
      roadmaps: [{ id: 'map1', name: 'Roadmap', description: '', published: true, nodeCount: 0, updatedAt: '' }],
    }));
    routeParams.next(convertToParamMap({ username: 'another-user' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href*="/roadmaps/map1"]').getAttribute('href'))
      .toContain('?view=public');
    routeParams.next(convertToParamMap({ username: 'me' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href*="/roadmaps/map1"]').getAttribute('href'))
      .not.toContain('?view=public');
  });

  it('shows the profile visit count returned by the service', () => {
    expect(component.views).toBe(7);
  });

  it('edits the profile fields and technology stack', () => {
    component.editProfile();
    expect(component.editedLocation).toBe('Unknown');
    component.cancelProfile();

    component.editStack();
    component.technologyInput = 'TypeScript';
    component.addTechnology();

    expect(component.editedStack).toEqual(['TypeScript']);
    component.removeTechnology('TypeScript');
    expect(component.editedStack).toEqual([]);
  });

  it('opens cover image editing with the saved URL', () => {
    ownUser.update((user) => ({ ...user, cover_url: 'https://example.com/cover.jpg' }));
    component.editCover();

    expect(component.editedCover).toBe('https://example.com/cover.jpg');
  });

  it('closes the project form on Escape', () => {
    component.newProject();
    component.projectError = 'An error';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(component.creatingProject).toBe(false);
    expect(component.projectError).toBe('');
    expect(fixture.nativeElement.querySelector('.project-form')).toBeNull();
  });

  it('closes the project form only when clicking the backdrop', () => {
    component.newProject();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const backdrop: HTMLElement = fixture.nativeElement.querySelector('.avatar-popup');
    const input = backdrop.querySelector('input')!;

    input.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(component.creatingProject).toBe(true);

    backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(component.creatingProject).toBe(false);
    expect(fixture.nativeElement.querySelector('.project-form')).toBeNull();
  });
});

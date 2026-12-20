import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-home-page',
  templateUrl: './home.page.html',
  styleUrl: './home.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage implements OnInit {
  protected readonly auth = inject(AuthService);

  ngOnInit(): void {
    // Pick up role/name changes made since login. A 401 signs out via the interceptor.
    this.auth.refreshUser().subscribe({ error: () => undefined });
  }
}

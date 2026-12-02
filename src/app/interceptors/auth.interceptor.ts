import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const baseUrl = environment.apiBaseUrl;
  const ehRequisicaoApi = req.url.startsWith('/api') || req.url.startsWith(baseUrl);
  const ehLogin = req.url.includes('/auth/login');

  let requisicao = req;
  if (ehRequisicaoApi && !ehLogin) {
    const token = auth.obterToken();
    if (token && !req.headers.has('Authorization')) {
      requisicao = req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      });
    }
  }

  return next(requisicao).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        ehRequisicaoApi &&
        !ehLogin &&
        error.status === 401
      ) {
        auth.sair('sessao-expirada');
      }
      return throwError(() => error);
    }),
  );
};

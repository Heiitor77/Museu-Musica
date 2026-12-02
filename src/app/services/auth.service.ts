import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { sessaoGet, sessaoRemove, sessaoSet } from '../ssr-safe';

export type PerfilAcesso = 'Administrador' | 'Responsável pelo acervo' | 'Funcionário';

export interface UsuarioSessao {
  id_usuario?: number;
  usuario: string;
  nome: string;
  cargo: string;
}

interface LoginApiResponse {
  sucesso?: boolean;
  mensagem?: string;
  token?: string;
  usuario?: {
    id_usuario?: number;
    nome?: string;
    username?: string;
    cargo?: string;
  };
}

export const CHAVE_SESSAO_USUARIO = 'usuarioLogado';
export const CHAVE_TOKEN_AUTH = 'authToken';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly baseUrl = environment.apiBaseUrl;

  constructor(
    private readonly http: HttpClient,
    private readonly router: Router,
  ) {}

  async entrar(
    usuario: string,
    senha: string,
  ): Promise<{ ok: true; sessao: UsuarioSessao } | { ok: false; erro: string }> {
    const loginLimpo = usuario.trim();
    if (!loginLimpo || !senha) {
      return { ok: false, erro: 'Informe o usuário e a senha para entrar.' };
    }

    try {
      const resposta = await firstValueFrom(
        this.http.post<LoginApiResponse>(`${this.baseUrl}/auth/login`, {
          username: loginLimpo,
          senha,
        }),
      );

      if (!resposta?.token || !resposta?.usuario) {
        return {
          ok: false,
          erro: resposta?.mensagem || 'Resposta de autenticação inválida retornada pela API.',
        };
      }

      const sessao: UsuarioSessao = {
        id_usuario: resposta.usuario.id_usuario,
        usuario: resposta.usuario.username ?? loginLimpo,
        nome: resposta.usuario.nome ?? loginLimpo,
        cargo: resposta.usuario.cargo ?? 'Funcionário',
      };

      sessaoSet(CHAVE_TOKEN_AUTH, resposta.token);
      sessaoSet(CHAVE_SESSAO_USUARIO, JSON.stringify(sessao));
      return { ok: true, sessao };
    } catch (error) {
      return { ok: false, erro: this.extrairErroLogin(error) };
    }
  }

  private extrairErroLogin(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Não foi possível conectar ao servidor da API. Verifique se o backend está em execução na porta configurada.';
      }
      if (error.status === 200 || /Http failure during parsing/i.test(error.message || '')) {
        return 'A API retornou uma resposta inválida (não JSON). Verifique se o backend e o proxy /api estão ativos.';
      }
      const body = error.error as {
        mensagem?: unknown;
        erro?: unknown;
        erros?: Array<{ msg?: string; mensagem?: string }>;
      } | null;

      if (Array.isArray(body?.erros) && body.erros.length > 0) {
        const msgs = body.erros
          .map((e) => e.msg || e.mensagem)
          .filter((m): m is string => typeof m === 'string' && m.length > 0);
        if (msgs.length > 0) return msgs.join(' ');
      }
      if (typeof body?.mensagem === 'string' && body.mensagem) return body.mensagem;
      if (typeof body?.erro === 'string' && body.erro) return body.erro;
      if (error.status === 401) return 'Usuário ou senha inválidos.';
    }
    return 'Não foi possível realizar o login. Tente novamente.';
  }

  obterToken(): string | null {
    const token = sessaoGet(CHAVE_TOKEN_AUTH);
    return token && token.trim().length > 0 ? token : null;
  }

  obterSessao(): UsuarioSessao | null {
    const bruto = sessaoGet(CHAVE_SESSAO_USUARIO);
    if (!bruto) return null;

    try {
      const parsed = JSON.parse(bruto) as Partial<UsuarioSessao>;
      if (!parsed || typeof parsed !== 'object' || !parsed.nome) {
        this.limparSessao();
        return null;
      }
      return {
        id_usuario: typeof parsed.id_usuario === 'number' ? parsed.id_usuario : undefined,
        usuario: parsed.usuario ?? '',
        nome: parsed.nome ?? 'Usuário',
        cargo: parsed.cargo ?? 'Funcionário',
      };
    } catch {
      this.limparSessao();
      return null;
    }
  }

  estaAutenticado(): boolean {
    return this.obterSessao() !== null && this.obterToken() !== null;
  }

  isAdmin(sessao: UsuarioSessao | null = this.obterSessao()): boolean {
    const cargo = (sessao?.cargo ?? '').toLowerCase();
    return cargo.includes('admin');
  }

  perfilLabel(sessao: UsuarioSessao | null = this.obterSessao()): string {
    return this.isAdmin(sessao) ? 'Administrador' : (sessao?.cargo || 'Funcionário');
  }

  limparSessao(): void {
    sessaoRemove(CHAVE_SESSAO_USUARIO);
    sessaoRemove(CHAVE_TOKEN_AUTH);
  }

  sair(motivo?: string): void {
    this.limparSessao();
    void this.router.navigate(['/login'], motivo ? { queryParams: { motivo } } : undefined);
  }
}

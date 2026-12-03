import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-login-component',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login-component.html',
  styleUrl: './login-component.css',
})
export class LoginComponent implements OnInit {
  usuario = '';
  senha = '';
  mostrarSenha = false;
  tentouEnviar = false;
  carregando = false;
  erro = '';
  avisoSessao = '';

  constructor(
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly auth: AuthService,
    @Inject(PLATFORM_ID) private readonly platformId: object,
  ) {}

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    if (this.route.snapshot.queryParamMap.get('motivo') === 'sessao-expirada') {
      this.avisoSessao = 'Sua sessão expirou ou o acesso não está autorizado. Entre novamente para continuar.';
    }

    if (this.auth.estaAutenticado()) {
      void this.router.navigate(['/dashboard']);
    }
  }

  async entrar(): Promise<void> {
    if (this.carregando) return;
    this.tentouEnviar = true;
    this.erro = '';
    this.avisoSessao = '';

    if (!this.usuario.trim() || !this.senha) {
      this.erro = 'Informe o usuário e a senha para entrar.';
      return;
    }

    this.carregando = true;
    try {
      const resultado = await this.auth.entrar(this.usuario, this.senha);
      if (!resultado.ok) {
        this.erro = resultado.erro;
        return;
      }
      await this.router.navigate(['/dashboard']);
    } finally {
      this.carregando = false;
    }
  }
}

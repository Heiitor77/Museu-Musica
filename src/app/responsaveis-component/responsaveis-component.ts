import { Component, Inject, OnInit, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, DatePipe, isPlatformBrowser } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import {
  AcervoApiService,
  ApiResponsavel,
  ApiUsuario,
} from '../services/acervo-api.service';
import { AuthService, UsuarioSessao } from '../services/auth.service';
import { AppShellHeaderComponent } from '../shared/app-shell-header/app-shell-header';
import { AppShellFooterComponent } from '../shared/app-shell-footer/app-shell-footer';
import { PageHeaderComponent } from '../shared/page-header/page-header';
import { FeedbackBannerComponent } from '../shared/feedback-banner/feedback-banner';
import { ConfirmDialogComponent } from '../shared/confirm-dialog/confirm-dialog';
import { StatusBadgeComponent } from '../shared/status-badge/status-badge';

type AbaEquipe = 'responsaveis' | 'usuarios';

@Component({
  selector: 'app-responsaveis-component',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    DatePipe,
    AppShellHeaderComponent,
    AppShellFooterComponent,
    PageHeaderComponent,
    FeedbackBannerComponent,
    ConfirmDialogComponent,
    StatusBadgeComponent,
  ],
  templateUrl: './responsaveis-component.html',
  styleUrl: './responsaveis-component.css',
})
export class ResponsaveisComponent implements OnInit {
  private readonly fb = inject(FormBuilder);

  usuario: UsuarioSessao = { usuario: '', nome: 'Usuário', cargo: '' };
  aba: AbaEquipe = 'responsaveis';

  responsaveis: ApiResponsavel[] = [];
  usuarios: ApiUsuario[] = [];

  readonly cargosPermitidos = [
    'Administrador',
    'Responsável pelo acervo',
    'Funcionário',
  ] as const;

  formulario = this.fb.nonNullable.group({
    id_usuario: [0, [Validators.required, Validators.min(1)]],
    cargo: ['', [Validators.required, Validators.maxLength(50)]],
  });

  usuarioForm = this.fb.nonNullable.group({
    nome: ['', [Validators.required, Validators.maxLength(100)]],
    username: ['', [Validators.required, Validators.minLength(4), Validators.maxLength(50), Validators.pattern(/^[a-zA-Z0-9._-]+$/)]],
    senha: ['', [Validators.minLength(8), Validators.maxLength(72)]],
    cargo: ['Funcionário', Validators.required],
    status: ['Ativo', Validators.required],
  });

  selecionado: number | null = null;
  usuarioEditando: number | null = null;
  responsavelExcluir: ApiResponsavel | null = null;
  usuarioDesativar: ApiUsuario | null = null;

  filtro = '';
  filtroUsuario = '';
  carregando = false;
  salvando = false;
  excluindo = false;
  erro = '';
  sucesso = '';

  constructor(
    private readonly api: AcervoApiService,
    private readonly auth: AuthService,
    private readonly router: Router,
    @Inject(PLATFORM_ID) private readonly platformId: object,
  ) {}

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const sessao = this.auth.obterSessao();
    if (!sessao) {
      void this.router.navigate(['/login']);
      return;
    }
    this.usuario = sessao;
    void this.carregar();
  }

  get isAdmin(): boolean {
    return this.auth.isAdmin(this.usuario);
  }

  get filtrados(): ApiResponsavel[] {
    const termo = this.filtro.trim().toLowerCase();
    return this.responsaveis.filter((r) => {
      const user = this.encontrarUsuario(r.id_usuario);
      const texto = `${r.id_usuario} ${r.cargo} ${user?.nome ?? ''} ${user?.username ?? ''}`.toLowerCase();
      return texto.includes(termo);
    });
  }

  get usuariosFiltrados(): ApiUsuario[] {
    const termo = this.filtroUsuario.trim().toLowerCase();
    return this.usuarios.filter((u) =>
      `${u.nome} ${u.username} ${u.cargo} ${u.status}`.toLowerCase().includes(termo),
    );
  }

  encontrarUsuario(idUsuario: number): ApiUsuario | undefined {
    return this.usuarios.find((u) => u.id_usuario === idUsuario);
  }

  usuarioDescricao(idUsuario: number): string {
    const u = this.encontrarUsuario(idUsuario);
    return u ? `${u.nome} (@${u.username})` : `Usuário #${idUsuario}`;
  }

  setAba(aba: AbaEquipe): void {
    if (aba === 'usuarios' && !this.isAdmin) return;
    this.aba = aba;
    this.erro = '';
    this.sucesso = '';
  }

  aoSelecionarUsuario(): void {
    const id = Number(this.formulario.controls.id_usuario.value);
    const user = this.encontrarUsuario(id);
    if (user && !this.formulario.controls.cargo.value.trim()) {
      this.formulario.patchValue({ cargo: user.cargo });
    }
  }

  async carregar(): Promise<void> {
    this.carregando = true;
    this.erro = '';
    try {
      const [responsaveis, usuarios] = await Promise.all([
        this.api.listarResponsaveis(),
        this.isAdmin ? this.api.listarUsuarios() : Promise.resolve([] as ApiUsuario[]),
      ]);
      this.responsaveis = responsaveis;
      this.usuarios = usuarios;
    } catch (error) {
      this.erro = this.api.mensagemErro(error);
    } finally {
      this.carregando = false;
    }
  }

  novo(): void {
    this.selecionado = null;
    this.formulario.reset({ id_usuario: 0, cargo: '' });
    this.erro = '';
    this.sucesso = '';
  }

  editar(r: ApiResponsavel): void {
    if (!this.isAdmin) {
      this.erro = 'A gestão de responsáveis é restrita a usuários com perfil Administrador.';
      return;
    }
    this.selecionado = r.id_responsavel;
    this.formulario.patchValue({ id_usuario: r.id_usuario, cargo: r.cargo });
    this.erro = '';
    this.sucesso = '';
  }

  async salvar(): Promise<void> {
    if (!this.isAdmin) {
      this.erro = 'Apenas Administradores podem cadastrar ou editar responsáveis.';
      return;
    }
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }
    this.salvando = true;
    this.erro = '';
    this.sucesso = '';
    try {
      if (this.selecionado) await this.api.atualizarResponsavel(this.selecionado, this.formulario.getRawValue());
      else await this.api.criarResponsavel(this.formulario.getRawValue());
      this.sucesso = this.selecionado ? 'Responsável atualizado.' : 'Responsável cadastrado.';
      this.novo();
      await this.carregar();
    } catch (error) {
      this.erro = this.api.mensagemErro(error);
    } finally {
      this.salvando = false;
    }
  }

  solicitarExclusao(r: ApiResponsavel): void {
    if (!this.isAdmin) {
      this.erro = 'A exclusão de responsáveis é restrita a usuários com perfil Administrador.';
      return;
    }
    this.responsavelExcluir = r;
  }

  async confirmarExclusao(): Promise<void> {
    if (!this.responsavelExcluir) return;
    this.excluindo = true;
    this.erro = '';
    this.sucesso = '';
    try {
      await this.api.removerResponsavel(this.responsavelExcluir.id_responsavel);
      if (this.selecionado === this.responsavelExcluir.id_responsavel) this.novo();
      this.sucesso = 'Responsável removido com sucesso.';
      this.responsavelExcluir = null;
      await this.carregar();
    } catch (error) {
      this.erro = this.api.mensagemErro(error);
    } finally {
      this.excluindo = false;
    }
  }

  novoUsuario(): void {
    this.usuarioEditando = null;
    this.usuarioForm.reset({
      nome: '',
      username: '',
      senha: '',
      cargo: 'Funcionário',
      status: 'Ativo',
    });
    this.usuarioForm.controls.senha.setValidators([
      Validators.required,
      Validators.minLength(8),
      Validators.maxLength(72),
    ]);
    this.usuarioForm.controls.senha.updateValueAndValidity();
    this.erro = '';
    this.sucesso = '';
  }

  editarUsuario(u: ApiUsuario): void {
    if (!this.isAdmin) return;
    this.usuarioEditando = u.id_usuario;
    this.usuarioForm.reset({
      nome: u.nome,
      username: u.username,
      senha: '',
      cargo: u.cargo,
      status: u.status || 'Ativo',
    });
    this.usuarioForm.controls.senha.clearValidators();
    this.usuarioForm.controls.senha.updateValueAndValidity();
    this.erro = '';
    this.sucesso = '';
  }

  async salvarUsuario(): Promise<void> {
    if (!this.isAdmin) {
      this.erro = 'Apenas Administradores podem gerenciar usuários.';
      return;
    }
    if (!this.usuarioEditando) {
      this.usuarioForm.controls.senha.setValidators([
        Validators.required,
        Validators.minLength(8),
        Validators.maxLength(72),
      ]);
      this.usuarioForm.controls.senha.updateValueAndValidity();
    }
    if (this.usuarioForm.invalid) {
      this.usuarioForm.markAllAsTouched();
      return;
    }

    const v = this.usuarioForm.getRawValue();
    this.salvando = true;
    this.erro = '';
    this.sucesso = '';
    try {
      if (this.usuarioEditando) {
        await this.api.atualizarUsuario(this.usuarioEditando, {
          nome: v.nome.trim(),
          username: v.username.trim(),
          cargo: v.cargo,
          status: v.status,
        });
        this.sucesso = 'Usuário atualizado com sucesso.';
      } else {
        await this.api.criarUsuario({
          nome: v.nome.trim(),
          username: v.username.trim(),
          senha: v.senha,
          cargo: v.cargo,
        });
        this.sucesso = 'Usuário cadastrado com sucesso.';
      }
      this.novoUsuario();
      await this.carregar();
    } catch (error) {
      this.erro = this.api.mensagemErro(error);
    } finally {
      this.salvando = false;
    }
  }

  solicitarDesativacaoUsuario(u: ApiUsuario): void {
    if (!this.isAdmin) return;
    this.usuarioDesativar = u;
  }

  async confirmarDesativacaoUsuario(): Promise<void> {
    if (!this.usuarioDesativar) return;
    this.excluindo = true;
    this.erro = '';
    this.sucesso = '';
    try {
      await this.api.desativarUsuario(this.usuarioDesativar.id_usuario);
      if (this.usuarioEditando === this.usuarioDesativar.id_usuario) {
        this.novoUsuario();
      }
      this.sucesso = `Usuário “${this.usuarioDesativar.nome}” desativado.`;
      this.usuarioDesativar = null;
      await this.carregar();
    } catch (error) {
      this.erro = this.api.mensagemErro(error);
    } finally {
      this.excluindo = false;
    }
  }

  sair(): void {
    this.auth.sair();
  }
}

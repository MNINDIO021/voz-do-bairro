const SUPABASE_URL = 'https://twusocutiijgmispynhu.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_ENbKD5eFymyr_xc9Enuq1A_H8cOMJ5B';

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const authScreen = document.getElementById('auth-screen');
const appScreen = document.getElementById('app-screen');
const authAlert = document.getElementById('auth-alert');
const authTabs = document.getElementById('auth-tabs');
const formLogin = document.getElementById('form-login');
const formRegister = document.getElementById('form-register');
const forgotBox = document.getElementById('forgot-box');

let currentUser = null;
let currentPerfil = null;
let todasOcorrencias = [];
let minhasCobrancasIds = new Set();
let fotoBase64Atual = null;

// ESTADO DA RECUPERAÇÃO DE SENHA
let canalRecuperacao = 'email';
let destinoRecuperacao = '';

function showAlert(msg, isSuccess = false) {
  authAlert.textContent = msg;
  authAlert.className = isSuccess ? 'alert success' : 'alert';
  authAlert.classList.remove('hidden');
}

function formatarTelefone(valor) {
  let v = valor.replace(/\D/g, '').slice(0, 11);
  if (v.length > 6) v = `(${v.slice(0, 2)}) ${v.slice(2, 7)}-${v.slice(7)}`;
  else if (v.length > 2) v = `(${v.slice(0, 2)}) ${v.slice(2)}`;
  else if (v.length > 0) v = `(${v}`;
  return v;
}

// ALTERNAR ABAS LOGIN / CADASTRO
document.getElementById('tab-login').addEventListener('click', () => {
  document.getElementById('tab-login').classList.add('active');
  document.getElementById('tab-register').classList.remove('active');
  formLogin.classList.remove('hidden');
  formRegister.classList.add('hidden');
  forgotBox.classList.add('hidden');
  authTabs.classList.remove('hidden');
  authAlert.classList.add('hidden');
});

document.getElementById('tab-register').addEventListener('click', () => {
  document.getElementById('tab-register').classList.add('active');
  document.getElementById('tab-login').classList.remove('active');
  formRegister.classList.remove('hidden');
  formLogin.classList.add('hidden');
  forgotBox.classList.add('hidden');
  authTabs.classList.remove('hidden');
  authAlert.classList.add('hidden');
});

// ABRIR / FECHAR RECUPERAÇÃO DE SENHA
document.getElementById('btn-open-forgot').addEventListener('click', () => {
  formLogin.classList.add('hidden');
  formRegister.classList.add('hidden');
  authTabs.classList.add('hidden');
  authAlert.classList.add('hidden');
  forgotBox.classList.remove('hidden');
  document.getElementById('form-forgot-step1').classList.remove('hidden');
  document.getElementById('form-forgot-step2').classList.add('hidden');
});

document.getElementById('btn-back-login').addEventListener('click', () => {
  forgotBox.classList.add('hidden');
  authTabs.classList.remove('hidden');
  formLogin.classList.remove('hidden');
  authAlert.classList.add('hidden');
});

document.getElementById('btn-resend-code').addEventListener('click', () => {
  document.getElementById('form-forgot-step2').classList.add('hidden');
  document.getElementById('form-forgot-step1').classList.remove('hidden');
  authAlert.classList.add('hidden');
});

// SELECIONAR CANAL (E-MAIL, WHATSAPP OU SMS)
const inputForgotDestino = document.getElementById('forgot-destino');
const labelForgotDestino = document.getElementById('forgot-destino-label');
const inputForgotCode = document.getElementById('forgot-code');

document.querySelectorAll('.channel-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.channel-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    canalRecuperacao = btn.dataset.canal;
    inputForgotDestino.value = '';
    authAlert.classList.add('hidden');

    if (canalRecuperacao === 'email') {
      labelForgotDestino.textContent = 'E-mail cadastrado';
      inputForgotDestino.type = 'email';
      inputForgotDestino.placeholder = 'seuemail@exemplo.com';
      inputForgotCode.placeholder = '000000';
    } else if (canalRecuperacao === 'whatsapp') {
      labelForgotDestino.textContent = 'WhatsApp cadastrado';
      inputForgotDestino.type = 'tel';
      inputForgotDestino.placeholder = '(21) 99999-9999';
      inputForgotCode.placeholder = '0000';
    } else {
      labelForgotDestino.textContent = 'Celular cadastrado para SMS';
      inputForgotDestino.type = 'tel';
      inputForgotDestino.placeholder = '(21) 99999-9999';
      inputForgotCode.placeholder = '0000';
    }
  });
});

inputForgotDestino.addEventListener('input', (e) => {
  if (canalRecuperacao === 'whatsapp' || canalRecuperacao === 'sms') {
    e.target.value = formatarTelefone(e.target.value);
  }
});

inputForgotCode.addEventListener('input', (e) => {
  e.target.value = e.target.value.replace(/\D/g, '');
});

// ETAPA 1: DISPARAR CÓDIGO EXCLUSIVAMENTE PARA O CANAL CADASTRADO
document.getElementById('form-forgot-step1').addEventListener('submit', async (e) => {
  e.preventDefault();
  authAlert.classList.add('hidden');
  destinoRecuperacao = inputForgotDestino.value.trim();

  const btn = document.getElementById('btn-send-code');
  btn.disabled = true;
  btn.textContent = 'Enviando...';

  if (canalRecuperacao === 'email') {
    const { error } = await sb.auth.resetPasswordForEmail(destinoRecuperacao);
    btn.disabled = false;
    btn.textContent = 'Enviar código de verificação';

    if (error) {
      showAlert('Não foi possível enviar o e-mail: ' + error.message);
      return;
    }

    document.getElementById('forgot-sent-info').textContent =
      `Enviamos um código de verificação para ${destinoRecuperacao}. Verifique sua caixa de entrada e spam.`;
    document.getElementById('form-forgot-step1').classList.add('hidden');
    document.getElementById('form-forgot-step2').classList.remove('hidden');
    inputForgotCode.value = '';
    inputForgotCode.focus();
  } else {
    const { data, error } = await sb.functions.invoke('enviar-codigo-recuperacao', {
      body: { canal: canalRecuperacao, destino: destinoRecuperacao }
    });

    btn.disabled = false;
    btn.textContent = 'Enviar código de verificação';

    if (error || !data?.ok) {
      showAlert(
        data?.error ||
        'O disparo automático por WhatsApp/SMS ainda não está conectado ao provedor. Use a opção E-mail.'
      );
      return;
    }

    const canalNome = canalRecuperacao === 'whatsapp' ? 'WhatsApp' : 'SMS';
    document.getElementById('forgot-sent-info').textContent =
      `Código de 4 dígitos enviado via ${canalNome} para o número cadastrado.`;
    document.getElementById('form-forgot-step1').classList.add('hidden');
    document.getElementById('form-forgot-step2').classList.remove('hidden');
    inputForgotCode.value = '';
    inputForgotCode.focus();
  }
});

// ETAPA 2: VALIDAR CÓDIGO RECEBIDO E GRAVAR NOVA SENHA
document.getElementById('form-forgot-step2').addEventListener('submit', async (e) => {
  e.preventDefault();
  authAlert.classList.add('hidden');

  const codigoDigitado = inputForgotCode.value.trim();
  const novaSenha = document.getElementById('forgot-new-pass').value;
  const confirmarSenha = document.getElementById('forgot-confirm-pass').value;

  if (novaSenha !== confirmarSenha) {
    showAlert('As senhas digitadas não conferem.');
    return;
  }

  const btn = document.getElementById('btn-reset-pass');
  btn.disabled = true;
  btn.textContent = 'Validando código...';

  if (canalRecuperacao === 'email') {
    const { error: verifyError } = await sb.auth.verifyOtp({
      email: destinoRecuperacao,
      token: codigoDigitado,
      type: 'recovery'
    });

    if (verifyError) {
      btn.disabled = false;
      btn.textContent = 'Redefinir Senha';
      showAlert('Código inválido ou expirado. Verifique o código enviado ao seu e-mail.');
      return;
    }

    const { error: updateError } = await sb.auth.updateUser({ password: novaSenha });
    await sb.auth.signOut();

    btn.disabled = false;
    btn.textContent = 'Redefinir Senha';

    if (updateError) {
      const { error: updateError } = await sb.auth.updateUser({ password: novaSenha });

    btn.disabled = false;
    btn.textContent = 'Redefinir Senha';

    if (updateError) {
      const msgErro = updateError.message.includes('different from the old password')
        ? 'A nova senha precisa ser diferente da senha atual.'
        : updateError.message;
      showAlert('Erro ao atualizar senha: ' + msgErro);
      return;
    }

    await sb.auth.signOut();
    }
  } else {
    const { error } = await sb.rpc('redefinir_senha_com_codigo', {
      p_canal: canalRecuperacao,
      p_destino: destinoRecuperacao,
      p_codigo: codigoDigitado,
      p_nova_senha: novaSenha
    });

    btn.disabled = false;
    btn.textContent = 'Redefinir Senha';

    if (error) {
      showAlert(error.message || 'Código de 4 dígitos inválido ou expirado.');
      return;
    }
  }

  document.getElementById('form-forgot-step2').reset();
  forgotBox.classList.add('hidden');
  authTabs.classList.remove('hidden');
  formLogin.classList.remove('hidden');
  showAlert('Senha redefinida com sucesso! Já pode entrar com sua nova senha.', true);
});

// MÁSCARA DE WHATSAPP NO CADASTRO
document.getElementById('reg-whatsapp').addEventListener('input', (e) => {
  e.target.value = formatarTelefone(e.target.value);
});

// CADASTRO
formRegister.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nome = document.getElementById('reg-nome').value.trim().replace(/\s+/g, ' ');
  if (nome.split(' ').filter(Boolean).length < 2) {
    showAlert('Por favor, informe seu nome e sobrenome completos.');
    return;
  }

  const whatsapp = document.getElementById('reg-whatsapp').value.trim();
  const bairro = document.getElementById('reg-bairro').value;
  const dataNascimento = document.getElementById('reg-nascimento').value;
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;

  const btn = document.getElementById('btn-register');
  btn.disabled = true;
  btn.textContent = 'Cadastrando...';

  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) {
    showAlert('Erro ao cadastrar: ' + error.message);
    btn.disabled = false;
    btn.textContent = 'Concluir Cadastro';
    return;
  }

  if (data.user) {
    const { error: perfilError } = await sb.from('perfis').insert({
      id: data.user.id,
      nome_completo: nome,
      whatsapp,
      bairro,
      data_nascimento: dataNascimento
    });
    if (perfilError) {
      showAlert('Conta criada, mas houve erro ao salvar perfil: ' + perfilError.message);
      btn.disabled = false;
      btn.textContent = 'Concluir Cadastro';
      return;
    }
    iniciarSessao(data.user);
  }

  btn.disabled = false;
  btn.textContent = 'Concluir Cadastro';
});

// LOGIN
formLogin.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const btn = document.getElementById('btn-login');
  btn.disabled = true;
  btn.textContent = 'Entrando...';

  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    showAlert('E-mail ou senha inválidos.');
    btn.disabled = false;
    btn.textContent = 'Entrar no Portal';
    return;
  }

  iniciarSessao(data.user);
  btn.disabled = false;
  btn.textContent = 'Entrar no Portal';
});

async function iniciarSessao(user) {
  currentUser = user;
  const { data: perfil } = await sb.from('perfis').select('*').eq('id', user.id).single();
  currentPerfil = perfil || { nome_completo: user.email, bairro: 'Icaraí', cargo: 'cidadao' };
  document.getElementById('user-greeting').textContent =
    `Olá, ${currentPerfil.nome_completo.split(' ')[0]} • ${currentPerfil.bairro}`;
  document.getElementById('oc-bairro').value = currentPerfil.bairro;

  const btnGabinete = document.getElementById('btn-painel-gabinete');
  if (btnGabinete) {
    if (['assessor', 'chefe_gabinete'].includes(currentPerfil.cargo)) {
      btnGabinete.classList.remove('hidden');
    } else {
      btnGabinete.classList.add('hidden');
    }
  }

  authScreen.classList.add('hidden');
  appScreen.classList.remove('hidden');
  carregarOcorrencias();
}
document.getElementById('btn-logout').addEventListener('click', async () => {
  await sb.auth.signOut();
  currentUser = null;
  minhasCobrancasIds.clear();
  appScreen.classList.add('hidden');
  authScreen.classList.remove('hidden');
});

async function carregarOcorrencias() {
  const [resOc, resCob] = await Promise.all([
    sb.from('ocorrencias').select('*').order('created_at', { ascending: false }),
    sb.from('ocorrencia_cobrancas').select('ocorrencia_id').eq('user_id', currentUser.id)
  ]);

  if (!resCob.error && resCob.data) {
    minhasCobrancasIds = new Set(resCob.data.map(item => item.ocorrencia_id));
  }

  if (!resOc.error && resOc.data) {
    todasOcorrencias = resOc.data;
    atualizarKPIs();
    renderizarLista();
  }
}

function atualizarKPIs() {
  document.getElementById('kpi-total').textContent = todasOcorrencias.length;
  document.getElementById('kpi-analisado').textContent = todasOcorrencias.filter(o => o.status === 'Analisado').length;
  document.getElementById('kpi-protocolado').textContent = todasOcorrencias.filter(o => o.status === 'Protocolado').length;
  document.getElementById('kpi-realizado').textContent = todasOcorrencias.filter(o => o.status === 'Realizado').length;
}

function renderizarLista() {
  const bairroFiltro = document.getElementById('filter-bairro').value;
  const statusFiltro = document.getElementById('filter-status').value;
  const apenasMinhas = document.getElementById('filter-minhas').checked;

  const filtradas = todasOcorrencias.filter(oc => {
    if (bairroFiltro && oc.bairro !== bairroFiltro) return false;
    if (statusFiltro && oc.status !== statusFiltro) return false;
    if (apenasMinhas && oc.user_id !== currentUser.id) return false;
    return true;
  });

  const container = document.getElementById('ocorrencias-list');
  if (filtradas.length === 0) {
    container.innerHTML = '<p class="empty-msg">Nenhuma ocorrência encontrada com esses filtros.</p>';
    return;
  }

  container.innerHTML = filtradas.map(oc => {
    const dataFmt = new Date(oc.created_at).toLocaleDateString('pt-BR');
    const step1 = 'done';
    const step2 = ['Protocolado', 'Realizado', 'Vetado'].includes(oc.status) ? 'done' : '';
    const step3Class = oc.status === 'Realizado' ? 'final-ok' : (oc.status === 'Vetado' ? 'final-veto' : '');
    const step3Texto = oc.status === 'Vetado' ? 'Vetado' : 'Realizado';

    const ehAutor = oc.user_id === currentUser.id;
    const jaCobrou = minhasCobrancasIds.has(oc.id);

    let botaoHtml = '';
    if (ehAutor) {
      botaoHtml = `<button type="button" class="btn-cobrar autor" disabled>Sua demanda (${oc.cobrancas})</button>`;
    } else if (jaCobrou) {
      botaoHtml = `<button type="button" class="btn-cobrar cobrado" disabled>✓ Cobrado (${oc.cobrancas})</button>`;
    } else {
      botaoHtml = `<button type="button" class="btn-cobrar" id="btn-cobrar-${oc.id}" onclick="reforcarCobranca(${oc.id})">Cobrar também (${oc.cobrancas})</button>`;
    }

    return `
      <article class="oc-card">
        <div class="oc-top">
          <span class="badge-cat">${oc.categoria}</span>
          <span class="badge-status status-${oc.status}">${oc.status}</span>
        </div>
        ${oc.foto_base64 ? `<img src="${oc.foto_base64}" class="oc-img" alt="Foto da ocorrência" />` : ''}
        <div>
          <strong>${oc.bairro} — ${oc.endereco}</strong>
          <p style="margin-top:4px;">${oc.descricao}</p>
        </div>
        <div class="stepper">
          <div class="step ${step1}">1. Analisado</div>
          <div class="step ${step2}">2. Protocolado</div>
          <div class="step ${step3Class}">3. ${step3Texto}</div>
        </div>
        <div class="gabinete-note"><strong>Andamento do Mandato:</strong> ${oc.nota_gabinete}</div>
        <div class="oc-footer">
          <span class="oc-meta">Por ${oc.autor_nome} • ${dataFmt}</span>
          ${botaoHtml}
        </div>
      </article>
    `;
  }).join('');
}

window.reforcarCobranca = async function (id) {
  if (minhasCobrancasIds.has(id)) return;

  const oc = todasOcorrencias.find(item => item.id === id);
  if (!oc || oc.user_id === currentUser.id) return;

  minhasCobrancasIds.add(id);
  oc.cobrancas += 1;

  const btn = document.getElementById(`btn-cobrar-${id}`);
  if (btn) {
    btn.disabled = true;
    btn.classList.add('cobrado');
    btn.textContent = `✓ Cobrado (${oc.cobrancas})`;
  }

  const { error } = await sb
    .from('ocorrencia_cobrancas')
    .insert({ ocorrencia_id: id, user_id: currentUser.id });

  if (error && error.code !== '23505') {
    minhasCobrancasIds.delete(id);
    oc.cobrancas -= 1;
    if (btn) {
      btn.disabled = false;
      btn.classList.remove('cobrado');
      btn.textContent = `Cobrar também (${oc.cobrancas})`;
    }
  }
};

document.getElementById('filter-bairro').addEventListener('change', renderizarLista);
document.getElementById('filter-status').addEventListener('change', renderizarLista);
document.getElementById('filter-minhas').addEventListener('change', renderizarLista);

document.getElementById('mob-todas').addEventListener('click', () => {
  document.getElementById('filter-minhas').checked = false;
  document.getElementById('mob-todas').classList.add('active');
  document.getElementById('mob-minhas').classList.remove('active');
  renderizarLista();
});

document.getElementById('mob-minhas').addEventListener('click', () => {
  document.getElementById('filter-minhas').checked = true;
  document.getElementById('mob-minhas').classList.add('active');
  document.getElementById('mob-todas').classList.remove('active');
  renderizarLista();
});

const modalNova = document.getElementById('modal-nova');
function abrirModalNova() {
  if (currentPerfil && currentPerfil.bairro) {
    document.getElementById('oc-bairro').value = currentPerfil.bairro;
  }
  modalNova.classList.remove('hidden');
}

document.getElementById('btn-open-modal').addEventListener('click', abrirModalNova);
document.getElementById('mob-nova').addEventListener('click', abrirModalNova);
document.getElementById('btn-close-modal').addEventListener('click', () => modalNova.classList.add('hidden'));

const selectCategoria = document.getElementById('oc-categoria');
const campoCategoriaOutro = document.getElementById('campo-categoria-outro');
const inputCategoriaOutro = document.getElementById('oc-categoria-outro');

selectCategoria.addEventListener('change', () => {
  if (selectCategoria.value === 'Outro') {
    campoCategoriaOutro.classList.remove('hidden');
    inputCategoriaOutro.required = true;
    inputCategoriaOutro.focus();
  } else {
    campoCategoriaOutro.classList.add('hidden');
    inputCategoriaOutro.required = false;
    inputCategoriaOutro.value = '';
  }
});

function processarImagem(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const maxW = 800;
      const scale = Math.min(1, maxW / img.width);
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      fotoBase64Atual = canvas.toDataURL('image/jpeg', 0.72);
      document.getElementById('photo-preview-img').src = fotoBase64Atual;
      document.getElementById('photo-preview-area').classList.remove('hidden');
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

document.getElementById('input-camera').addEventListener('change', (e) => processarImagem(e.target.files[0]));
document.getElementById('input-galeria').addEventListener('change', (e) => processarImagem(e.target.files[0]));
document.getElementById('btn-remove-photo').addEventListener('click', () => {
  fotoBase64Atual = null;
  document.getElementById('photo-preview-area').classList.add('hidden');
});

document.getElementById('form-ocorrencia').addEventListener('submit', async (e) => {
  e.preventDefault();

  let categoriaFinal = selectCategoria.value;
  if (categoriaFinal === 'Outro') {
    const textoOutro = inputCategoriaOutro.value.trim();
    if (!textoOutro) {
      alert('Por favor, escreva qual é o tipo de ocorrência.');
      inputCategoriaOutro.focus();
      return;
    }
    categoriaFinal = textoOutro.charAt(0).toUpperCase() + textoOutro.slice(1);
  }

  const btn = document.getElementById('btn-submit-oc');
  btn.disabled = true;
  btn.textContent = 'Enviando...';

  const nova = {
    user_id: currentUser.id,
    autor_nome: currentPerfil.nome_completo,
    categoria: categoriaFinal,
    bairro: document.getElementById('oc-bairro').value,
    endereco: document.getElementById('oc-endereco').value.trim(),
    descricao: document.getElementById('oc-descricao').value.trim(),
    foto_base64: fotoBase64Atual,
    acompanhar_mandato: document.getElementById('oc-cobrar').checked,
    status: 'Analisado',
    nota_gabinete: document.getElementById('oc-cobrar').checked
      ? 'Cobrança recebida pelo mandato e encaminhada para análise técnica.'
      : 'Registro público recebido no painel.'
  };

  const { error } = await sb.from('ocorrencias').insert(nova);
  if (error) {
    alert('Erro ao salvar ocorrência: ' + error.message);
  } else {
    document.getElementById('form-ocorrencia').reset();
    campoCategoriaOutro.classList.add('hidden');
    inputCategoriaOutro.required = false;
    fotoBase64Atual = null;
    document.getElementById('photo-preview-area').classList.add('hidden');
    modalNova.classList.add('hidden');
    carregarOcorrencias();
  }
  btn.disabled = false;
  btn.textContent = 'Enviar Ocorrência';
});

sb.auth.getSession().then(({ data }) => {
  if (data.session) iniciarSessao(data.session.user);
});
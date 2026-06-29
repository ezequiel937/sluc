<p align="center">
  <img src="https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=node.js&logoColor=white"/>
  <img src="https://img.shields.io/badge/MySQL-8.0%2B-4479A1?style=for-the-badge&logo=mysql&logoColor=white"/>
  <img src="https://img.shields.io/badge/Express-4.x-000000?style=for-the-badge&logo=express&logoColor=white"/>
  <img src="https://img.shields.io/badge/Licença-MIT-green?style=for-the-badge"/>
</p>

<h1 align="center">
  <br>
  <img src="public/img/logo.png" alt="Sluc" width="80">
  <br>
  Sluc — Sistema de Gerenciamento de Filas
  <br>
</h1>

<p align="center">
  Sistema completo de gerenciamento de filas e senhas para clínicas, cartórios, repartições públicas e qualquer organização que precise organizar o atendimento ao público.
</p>

<p align="center">
  <a href="#-funcionalidades">Funcionalidades</a> •
  <a href="#-módulos">Módulos</a> •
  <a href="#-requisitos">Requisitos</a> •
  <a href="#-instalação">Instalação</a> •
  <a href="#-configuração">Configuração</a> •
  <a href="#-uso">Uso</a> •
  <a href="#-perfis-de-acesso">Perfis</a> •
  <a href="#-contato">Contato</a>
</p>

---

## 📸 Screenshots

| Totem (geração de senha) | Painel de chamada (TV) |
|:---:|:---:|
| ![Totem](docs/screenshots/totem.png) | ![Painel](docs/screenshots/painel.png) |

| Dashboard Admin | Monitor em tempo real |
|:---:|:---:|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Monitor](docs/screenshots/monitor.png) |

---

## ✨ Funcionalidades

- 🎫 **Totem touch** — geração de senhas com seleção de serviço, nome do paciente e prioridade
- 📺 **Painel de TV** — exibição de chamadas em tempo real com animação, TTS (voz) e mídia configurável (YouTube, vídeo, imagem)
- 🖥️ **Atendimento** — tela do atendente com fila ao vivo, fura-fila e histórico
- 📊 **Monitor** — visão geral das filas por serviço em tempo real
- 🎯 **Despacho** — admin chama qualquer senha para qualquer guichê
- 📋 **Relatórios** — exportação CSV com filtros por data, serviço e atendente
- 🔄 **Reset automático** — zera as filas automaticamente no horário configurado
- 🖨️ **Impressão de senha** — suporte a impressora normal (A4) e térmica (80mm)
- ⚡ **Tempo real** — atualização via Socket.io sem precisar recarregar a página
- 🎨 **100% configurável** — logo, cores, mídia do painel, comportamento do totem

---

## 🧩 Módulos

| Rota | Descrição | Acesso |
|---|---|---|
| `/` | Totem — geração de senhas (touch) | Público |
| `/painel` | Painel de chamada para TV | Público |
| `/monitor` | Monitor de filas em tempo real | Público |
| `/atendimento` | Tela do atendente | Atendente+ |
| `/triagem` | Triagem de senhas | Triagem+ |
| `/admin` | Painel administrativo completo | Admin / Gerente |
| `/login` | Autenticação | — |

---

## 💻 Requisitos

- **Node.js** 18 ou superior
- **MySQL** 8.0+ ou **MariaDB** 10.4+
- Navegador moderno (Chrome, Edge, Firefox)

> Para impressão térmica automática: impressora ESC/POS instalada como padrão no sistema operacional.

---

## 🚀 Instalação

### Windows

```bash
# 1. Clone o repositório
git clone https://github.com/seu-usuario/sluc.git
cd sluc

# 2. Instale as dependências
npm install

# 3. Configure o ambiente
copy .env.example .env
# Edite o .env com as credenciais do seu banco

# 4. Execute o assistente de instalação
node install.js

# 5. Inicie o servidor
node server.js
```

### Linux / macOS

```bash
# 1. Clone o repositório
git clone https://github.com/seu-usuario/sluc.git
cd sluc

# 2. Instale as dependências
npm install

# 3. Configure o ambiente
cp .env.example .env
# Edite o .env com as credenciais do seu banco

# 4. Execute o assistente de instalação
node install.js

# 5. Inicie o servidor
node server.js
```

Acesse: **http://localhost:3000**

### Produção (com PM2)

```bash
# Instale o PM2 globalmente
npm install -g pm2

# Inicie o Sluc como serviço
pm2 start server.js --name sluc

# Configurar para iniciar com o sistema
pm2 startup
pm2 save
```

---

## ⚙️ Configuração

Edite o arquivo `.env` antes de iniciar:

```env
# Aplicação
PORT=3000
APP_URL=http://localhost:3000
APP_NAME=Sluc

# Banco de dados
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASS=sua_senha
DB_NAME=sluc

# Segurança (gere uma string aleatória longa)
SESSION_SECRET=sua_chave_secreta_aqui
```

---

## 📖 Uso

### Primeiro acesso

Após rodar `node install.js`, acesse o painel admin:

```
URL:   http://localhost:3000/login
Login: admin
Senha: admin123
```

> ⚠️ **Altere a senha padrão** imediatamente após o primeiro login em **Admin → Usuários**.

### Configuração inicial recomendada

1. **`/admin` → Serviços** — cadastre os tipos de atendimento (Ex: Consulta, Exame, Retorno)
2. **`/admin` → Guichês** — cadastre as salas/guichês e vincule os serviços
3. **`/admin` → Usuários** — crie os atendentes e defina os perfis
4. **`/admin` → Painel TV** — configure logo, cores e mídia de fundo
5. **`/admin` → Totem** — configure a aparência e o comportamento do totem

### Fluxo de atendimento

```
[Totem] Paciente gera senha
    ↓
[Painel TV] Exibe fila
    ↓
[Atendimento] Atendente clica "Chamar Próximo"
    ↓
[Painel TV] Anuncia a senha com voz (TTS) e destaca na tela
    ↓
[Atendimento] Atendente clica "Iniciar" → "Atendido" ou "Não compareceu"
```

---

## 👥 Perfis de acesso

| Perfil | Acesso |
|---|---|
| **Admin** | Tudo — configurações, relatórios, despacho, reset |
| **Gerente** | Dashboard, relatórios, despacho, monitor |
| **Atendente** | Tela de atendimento (fura-fila opcional) |
| **Triagem** | Tela de triagem de senhas |

---

## 🗂️ Estrutura do projeto

```
sluc/
├── config/          # Configuração do banco de dados
├── helpers/         # Funções utilitárias
├── middleware/       # Autenticação e CSRF
├── public/          # CSS, JS, imagens estáticas
├── routes/          # Rotas Express
├── views/           # Templates EJS
│   ├── admin/       # Painel administrativo
│   ├── atendimento/ # Tela do atendente
│   ├── layouts/     # Layouts compartilhados
│   ├── monitor/     # Monitor de filas
│   ├── painel/      # Painel de TV
│   └── totem/       # Totem touch
├── sql/             # Schema do banco
├── install.js       # Assistente de instalação
├── server.js        # Ponto de entrada
└── .env.example     # Modelo de configuração
```

---

## 🛡️ Segurança

- Todas as queries usam **prepared statements** (sem interpolação de SQL)
- Proteção **CSRF** em todos os formulários e APIs
- Escape de saída via `e()` para prevenir **XSS**
- Senhas com **bcrypt** (custo 12)
- **Rate limiting** no totem e no login

---

## 📄 Licença

MIT License — veja o arquivo [LICENSE](LICENSE) para detalhes.

Você pode usar, modificar e distribuir livremente. Se usar em produção, uma estrela ⭐ no repositório é muito apreciada!

---

## 📬 Contato

Desenvolvido por **Ezec Tech**

- Instagram: [@ezectech](https://instagram.com/ezectech)

---

<p align="center">Feito com ❤️ no Brasil</p>

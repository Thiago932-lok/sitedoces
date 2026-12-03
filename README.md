# NM Doceria

## Endereços

- Loja pública para clientes: `/`
- Painel administrativo restrito: `/admin`

O painel não aparece nos menus públicos. Os pedidos e as alterações de status continuam protegidos pela autenticação da API.

## Senha administrativa

Defina uma senha forte na variável de ambiente `ADMIN_PASSWORD` antes de iniciar o servidor. Use a mesma senha para entrar no painel em cada aparelho autorizado; cada aparelho cria sua própria sessão.

No PowerShell:

```powershell
$env:ADMIN_PASSWORD = "defina-uma-senha-forte"
node server.js
```

No Visual Studio Code, configure `ADMIN_PASSWORD` no ambiente antes de iniciar a configuração **NM Doceria - loja**. Em hospedagens, defina a variável no painel de ambiente/segredos do serviço. Não publique a senha no repositório.

Sem essa variável (ou sem uma senha já definida em `data/config.json`), o painel não aceita logins. Em produção, publique o site atrás de HTTPS e mantenha essa senha nos segredos da hospedagem.

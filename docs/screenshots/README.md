# Screenshots

Screenshots atuais na pasta:

| Ficheiro | Descrição | Dimensões | Estado |
|---|---|---|---|
| `01-login.png` | Página Login | 2828×1602 | ✅ Presente |
| `02-register.png` | Página Registo | 2932×1684 | ✅ Presente |
| `03-dashboard-desktop.png` | Dashboard Desktop (KPIs, gráficos, sugestões) | 2826×1602 | ✅ Presente |
| `04-dashboard-mobile.png` | Dashboard Mobile (375px viewport) | 478×1034 | ✅ Presente |
| `05-chat.png` | Chat Assistant aberto | — | ⚠️ **EM FALTA** |
| `06-rendimentos.png` | Página Rendimentos | 2828×1598 | ✅ Presente |
| `07-contas.png` | Página Contas & Património | 2828×1600 | ✅ Presente |
| `08-despesas-fixas.png` | Página Despesas Fixas/Recorrentes | 2828×1598 | ✅ Presente |
| `09-registar.png` | Página Registar Despesa (foto/texto/extrato) | — | ⚠️ **EM FALTA** |

## Extras (não referenciados no README)

| Ficheiro | Descrição | Dimensões |
|---|---|---|
| `_unmatched/orcamentos.png` | Página Orçamentos | 2830×1602 |
| `_unmatched/perfil.png` | Página Perfil | 2826×1598 |

## Como capturar os em falta

```bash
# Subir a stack
docker compose up -d

# Aceder a http://localhost:3000
# Login: demo@monitor.pt / demo12345

# 05-chat.png: Abrir chat (canto inf. dir.), capturar desktop
# 09-registar.png: Ir a página inicial "/", capturar form de registo
```

## Notas

- Use tema dark (padrão da app)
- Mostre dados do seed demo (contas, despesas, gráficos populados)
- Para mobile: Chrome DevTools → Device Toolbar → iPhone SE / iPhone 13 Pro
- Formato: PNG, otimizado para web
- Nomes canónicos: `NN-nome.png` (ordem numérica)
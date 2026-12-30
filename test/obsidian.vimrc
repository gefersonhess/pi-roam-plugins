" Obsidian Vim configuration (Vim Motions / Vimrc Support)
" Mirrors LazyVim + config/nvim/lua/plugins/notes.lua
" Requires Obsidian's built-in Vim key bindings OFF (vimMode false), or
" Vim Motions never loads this file.
let mapleader = " "
set clipboard=unnamed
set number
set relativenumber
set cursorline
set scrolloff=5
set whichkey=all
set workspacenav

nmap j gj
nmap k gk
vmap j gj
vmap k gk

" Free <Space> so it works as LazyVim <leader>
unmap <Space>

" ── Notes (<localleader> = \ from config/nvim/lua/plugins/notes.lua) ──
exmap note_find obcommand switcher:open
exmap note_search obcommand global-search:open
exmap note_tags obcommand tag-pane:open
exmap note_links obcommand outgoing-links:open
exmap note_backlinks obcommand backlink:open
exmap note_toc obcommand outline:open
exmap note_today obcommand daily-notes
exmap note_template obcommand templater-obsidian:create-new-note-from-template
exmap note_meeting obcommand templater-obsidian:create-templates/meeting.md
exmap note_quick obcommand templater-obsidian:create-templates/note.md
exmap note_interview obcommand templater-obsidian:create-templates/interview.md
exmap note_task obcommand templater-obsidian:create-templates/task.md
exmap note_checkbox obcommand editor:toggle-checklist-status
exmap note_timestamp obcommand templater-obsidian:templates/timestamp.md
exmap note_date obcommand templater-obsidian:templates/date.md
exmap follow_link obcommand editor:follow-link

nmap \f :note_find<CR>
nmap \s :note_search<CR>
nmap \g :note_tags<CR>
nmap \l :note_links<CR>
nmap \b :note_backlinks<CR>
nmap \h :note_toc<CR>
nmap \d :note_today<CR>
nmap \n :note_template<CR>
nmap \m :note_meeting<CR>
nmap \o :note_quick<CR>
nmap \i :note_interview<CR>
nmap \a :note_task<CR>
nmap \t :note_checkbox<CR>
nmap \v :follow_link<CR>
nmap <Space>nt :note_checkbox<CR>
nmap <Space>ot :note_timestamp<CR>
nmap <Space>od :note_date<CR>

" ── LazyVim file / search / vault organization (<Space>) ──
exmap file_new obcommand file-explorer:new-file
exmap file_move obcommand file-explorer:move-file
exmap file_rename obcommand workspace:edit-file-title
exmap file_delete obcommand app:delete-file
exmap file_reveal obcommand file-explorer:reveal-active-file
exmap sidebar_l obcommand app:toggle-left-sidebar
exmap sidebar_r obcommand app:toggle-right-sidebar
exmap palette obcommand command-palette:open

nmap <Space><Space> :note_find<CR>
nmap <Space>ff :note_find<CR>
nmap <Space>fr :note_find<CR>
nmap <Space>fb :note_find<CR>
nmap <Space>, :note_find<CR>
nmap <Space>/ :note_search<CR>
nmap <Space>sg :note_search<CR>
nmap <Space>ss :note_toc<CR>
nmap <Space>fn :file_new<CR>
nmap <Space>fm :file_move<CR>
nmap <Space>cr :file_rename<CR>
nmap <Space>fD :file_delete<CR>
nmap <Space>- :file_reveal<CR>
nmap <Space>e :sidebar_l<CR>
nmap <Space>ub :sidebar_r<CR>
nmap <Space>: :palette<CR>

" ── Pi Agent (<Space>a) — chat lives in the right sidebar ──
exmap pi_chat obcommand pi-agent:toggle-chat
exmap pi_browse obcommand pi-agent:browse-conversations
exmap pi_quick obcommand pi-agent:quick-prompt
exmap pi_restart obcommand pi-agent:restart-agent

nmap <Space>aa :pi_chat<CR>
nmap <Space>ab :pi_browse<CR>
nmap <Space>aq :pi_quick<CR>
nmap <Space>ar :pi_restart<CR>

" ── Buffers / Tabs & Splits ──
exmap tab_prev obcommand workspace:previous-tab
exmap tab_next obcommand workspace:next-tab
exmap tab_close obcommand workspace:close
exmap tab_only obcommand workspace:close-others
exmap split_v obcommand workspace:split-vertical
exmap split_h obcommand workspace:split-horizontal
exmap win_close obcommand workspace:close-tab-group
exmap focus_h obcommand editor:focus-left
exmap focus_j obcommand editor:focus-bottom
exmap focus_k obcommand editor:focus-top
exmap focus_l obcommand editor:focus-right

nmap H :tab_prev<CR>
nmap L :tab_next<CR>
nmap <Space>bd :tab_close<CR>
nmap <Space>bo :tab_only<CR>
nmap <Space>wv :split_v<CR>
nmap <Space>ws :split_h<CR>
nmap <Space>wd :win_close<CR>
nmap <C-h> :focus_h<CR>
nmap <C-j> :focus_j<CR>
nmap <C-k> :focus_k<CR>
nmap <C-l> :focus_l<CR>

" ── Navigation, Links, Folds & Preview (markdown.lua) ──
exmap go_back obcommand app:go-back
exmap go_forward obcommand app:go-forward
exmap toggle_source obcommand editor:toggle-source
exmap toggle_preview obcommand markdown:toggle-preview
exmap fold_toggle obcommand editor:toggle-fold
exmap fold_all obcommand editor:fold-all
exmap unfold_all obcommand editor:unfold-all

nmap <C-o> :go_back<CR>
nmap <C-i> :go_forward<CR>
nmap gd :follow_link<CR>
nmap gf :follow_link<CR>
nmap <CR> :follow_link<CR>
nmap gr :note_backlinks<CR>
nmap <Space>cp :toggle_source<CR>
nmap <Space>cP :toggle_preview<CR>
nmap za :fold_toggle<CR>
nmap zM :fold_all<CR>
nmap zR :unfold_all<CR>

" ── Global (non-editor) mappings: Hearth home, sidebars, graph, canvas ──
" Mirrors the note/leader nmaps above; cursor-bound maps stay editor-only.
" Adds Hearth home to Vim Motions default view types so gmaps reach it there
" (Space then starts the leader instead of ticking a task; use [ ] for boards).
set workspacenavviewtypes=markdown,graph,pdf,canvas,empty,image,bases,hearth-home-view

gmap \f :obcommand switcher:open
gmap \s :obcommand global-search:open
gmap \g :obcommand tag-pane:open
gmap \l :obcommand outgoing-links:open
gmap \b :obcommand backlink:open
gmap \h :obcommand outline:open
gmap \d :obcommand daily-notes
gmap \n :obcommand templater-obsidian:create-new-note-from-template
gmap \m :obcommand templater-obsidian:create-templates/meeting.md
gmap \o :obcommand templater-obsidian:create-templates/note.md
gmap \i :obcommand templater-obsidian:create-templates/interview.md
gmap \a :obcommand templater-obsidian:create-templates/task.md
gmap <Space><Space> :obcommand switcher:open
gmap <Space>ff :obcommand switcher:open
gmap <Space>fr :obcommand switcher:open
gmap <Space>fb :obcommand switcher:open
gmap <Space>, :obcommand switcher:open
gmap <Space>/ :obcommand global-search:open
gmap <Space>sg :obcommand global-search:open
gmap <Space>ss :obcommand outline:open
gmap <Space>fn :obcommand file-explorer:new-file
gmap <Space>fm :obcommand file-explorer:move-file
gmap <Space>cr :obcommand workspace:edit-file-title
gmap <Space>fD :obcommand app:delete-file
gmap <Space>- :obcommand file-explorer:reveal-active-file
gmap <Space>e :obcommand app:toggle-left-sidebar
gmap <Space>ub :obcommand app:toggle-right-sidebar
gmap <Space>: :obcommand command-palette:open
gmap <Space>bd :obcommand workspace:close
gmap <Space>bo :obcommand workspace:close-others
gmap <Space>wv :obcommand workspace:split-vertical
gmap <Space>ws :obcommand workspace:split-horizontal
gmap <Space>wd :obcommand workspace:close-tab-group
gmap <C-h> :obcommand editor:focus-left
gmap <C-j> :obcommand editor:focus-bottom
gmap <C-k> :obcommand editor:focus-top
gmap <C-l> :obcommand editor:focus-right
gmap gr :obcommand backlink:open

gwhichkeygroup <Space>a Pi Agent
gmap <Space>aa :obcommand pi-agent:toggle-chat
gmap <Space>ab :obcommand pi-agent:browse-conversations
gmap <Space>aq :obcommand pi-agent:quick-prompt
gmap <Space>ar :obcommand pi-agent:restart-agent

" ── Hearth home (<Space>h) — global, so they work from any view ──
" Card keys need "command": true on the card in hearth.json (opens it as a dialog).
gwhichkeygroup <Space>h Home
gmap <Space>hh :obcommand hearth:open-home
gmap <Space>h/ :obcommand hearth:focus-search
gmap <Space>h] :obcommand hearth:next-dashboard
gmap <Space>h[ :obcommand hearth:previous-dashboard
gmap <Space>h1 :obcommand hearth:open-dashboard-1
gmap <Space>h2 :obcommand hearth:open-dashboard-2
gmap <Space>ht :obcommand hearth:open-card-card-mxgbzmdy-1-9361

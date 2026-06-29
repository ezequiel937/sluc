/* Sluc — Painel JS extras */

var TIPOS_FEMININOS_TTS = ['Sala', 'Caixa', 'Recepção'];

function preposicaoTTS(tipo) {
    return TIPOS_FEMININOS_TTS.indexOf(tipo) !== -1 ? 'à' : 'ao';
}

/* TTS voice announcement (called from inline painel script) */
function anunciarVoz(cfg, chamada) {
    if (!cfg || cfg.voz_habilitada !== '1') return;
    if (!window.speechSynthesis) return;

    const codigo = chamada.codigo || chamada.senha  || '';
    const tipo   = chamada.guiche_tipo || 'Guichê';
    const prep   = preposicaoTTS(tipo);
    const guiche = chamada.guiche_nome || (tipo + ' ' + (chamada.guiche_numero || ''));
    const nome   = chamada.nome_paciente || '';

    let texto = '';
    if (cfg.voz_tipo === 'nome_e_guiche' && nome)
        texto = nome + ', dirija-se ' + prep + ' ' + guiche;
    else if (cfg.voz_tipo === 'nome' && nome)
        texto = nome;
    else if (cfg.voz_tipo === 'guiche')
        texto = 'Dirija-se ' + prep + ' ' + guiche;
    else
        texto = 'Senha ' + codigo.split('').join(' ') + ', dirija-se ' + prep + ' ' + guiche;

    window.speechSynthesis.cancel();

    setTimeout(function() {
        const utterance  = new SpeechSynthesisUtterance(texto);
        utterance.lang   = 'pt-BR';
        utterance.rate   = Math.max(0.5, Math.min(2, parseFloat(cfg.voz_velocidade) || 1.0));
        utterance.pitch  = 1;
        utterance.volume = 1;

        if (cfg.voz_nome) {
            const voices = window.speechSynthesis.getVoices();
            const found  = voices.find(function(v) { return v.name === cfg.voz_nome; });
            if (found) utterance.voice = found;
        }

        window.speechSynthesis.speak(utterance);
    }, 250);
}

# TCK-072B: Uppgradera BidiLiveAdapter till v1beta callbacks, aktiv verktygsloop och HIGH-nedväxling (Del 2/2)
**Måldomän:** path (src/features/path/)
**Målfiler:** `src/features/path/engine/bidiLiveAdapter.ts`
**Förutsättning:** TCK-065 (samt verifierad del 072A)

#### Destruktiva Handlingssteg
* Ta bort hårdkodad v1alpha-initiering och gammal standardmodell i bidiLiveAdapter.ts och ersätt med httpOptions apiVersion v1beta samt buildLiveConnectOptions från bidiLiveSessionHelper.
* Bevara clientFactory-grenen och befintligt receiveStream-stöd oförändrade så alla äldre adaptertester förblir gröna, och rör aldrig befintliga testfiler.

**Mekanisk Acceptans:** Ett hermetiskt Vitest-test i ren minneslogik utan riktig WebSocket eller window och utan spionramverk bevisar (med mock-sessioner som saknar receiveStream så callback-grenen verkligen körs) att:
1. `skapaBidiLiveAdapter(config)` i bidiLiveAdapter.ts (under 240 rader) returnerar en SessionAdapter vars async metod skicka tar CompiledPrompt och returnerar Promise med svar och tokensAnvanda. Den initierar injicerad sdkConstructor med apiKey och httpOptions apiVersion v1beta, anropar ai.live.connect med ett enda objekt bestående av model, config från buildLiveConnectOptions samt callbacks (onmessage, onerror, onclose), och skickar prompten via async sendClientContent med turns-array (role user, parts text) och turnComplete true.
2. Callback-strömmen ackumulerar text från både serverContent.modelTurn.parts[].text och serverContent.outputTranscription.text:
   - I MINIMAL avslutas turen när serverContent.turnComplete är true.
   - I LOW, MEDIUM och HIGH ignoreras en tidigare händelse med turnComplete true och interactionStatus IN_PROGRESS, och turen avslutas först när interactionStatus på serverContent eller rotnivå är IDLE.
3. Aktiv verktygsexekvering under öppen callback-session: när callbacks.onmessage tar emot toolCall.functionCalls i antingen MINIMAL eller HIGH anropas async executeTool direkt under den öppna sessionen och svaret skickas tillbaka via async session.sendToolResponse med functionResponses innan turen avslutas och modellens efterföljande text ackumuleras till slutsvar. Om executeTool kastar ett fel skickas felobjektet tillbaka via sendToolResponse utan att sessionen kraschar.
4. Säker engångs-nedväxling vid tyst HIGH-verktygstur: när en tur i HIGH med tools och executeTool når IDLE med noll verktygsanrop stänger adaptern session 1 i finally och öppnar exakt en ny session 2 med thinkingLevel MINIMAL och forceBlockingTools true (så verktygen får behavior BLOCKING). När session 2 levererar ett toolCall körs executeTool + sendToolResponse och slutsvaret returneras (totalt 2 sessioner öppnade och stängda). Om även session 2 avslutas med noll verktygsanrop returneras svaret direkt utan en tredje session.
5. Resurssäkerhet utan tomma catch-block: varje session stängs i finally, en delad settled-vakt hindrar dubbla avslut mellan onerror och onclose, och samtliga befintliga tester i domänen samt pnpm verify passerar med exit 0.

#### Misstagsäkring & Systemiska Invarianter
1. **Ingen receiveStream-genväg i nya tester:** Samtliga mock-sessioner i det nya testet ska sakna receiveStream och leverera meddelanden via callbacks.onmessage (efter sendClientContent), så att callback-grenen, IDLE-väntan och aktiv sendToolResponse bevisas på riktigt.
2. **Ingen krock med äldre tester:** Behåll if clientFactory-grenen oförändrad samt receiveStream-grenen när session exponerar receiveStream så tck-059 och tck-061 förblir 100 procent gröna. Skicka vidare config.systemInstruction till buildLiveConnectOptions om prompten saknar systeminstruktion.
3. **Gate 2c-renhet:** Skriv aldrig tomma catch-block i finally eller callbacks.

#### Scenariotriad
**Scenario: ATT FÖLJA – Skarp v1beta-callback-session med aktiv verktygsloop**
Givet skapaBidiLiveAdapter med sdkConstructor utan receiveStream När async skicka körs i MINIMAL eller HIGH med verktyg Så skickas prompten via sendClientContent, verktygsanrop besvaras direkt via sendToolResponse under öppen session och svaret avslutas på turnComplete respektive IDLE.
**Scenario: ATT VÄNDA OM – Engångs-nedväxling vid tyst HIGH-verktygstur utan loop**
Givet en HIGH-session med tools och executeTool som når IDLE utan verktygsanrop Så stängs session 1 och exakt en MINIMAL-session med BLOCKING öppnas och stängs i finally utan oändlig omstart.
**Scenario: ATT FÖRLIKAS – Full bakåtkompatibilitet och grön verifiering**
Givet att clientFactory och receiveStream bevaras orörda När pnpm verify körs Så passerar samtliga befintliga och nya tester med exit 0.

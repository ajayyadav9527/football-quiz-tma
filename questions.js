// Curated Football Quiz Bank — Categories & Difficulties inspired by AlphaPost Football Quiz Automation
export const CATEGORIES = [
  { id: 'all', name: 'Auto (Random Mix)', icon: '⚽' },
  { id: 'players', name: 'Famous Players', icon: '🌟' },
  { id: 'worldcup', name: 'World Cup & Euros', icon: '🏆' },
  { id: 'clubs', name: 'Champions League & Clubs', icon: '🏟️' },
  { id: 'rules', name: 'Rules & Records', icon: '📜' }
];

export const DIFFICULTIES = [
  { id: 'all', name: 'Mixed', timeSec: 15, mult: 1 },
  { id: 'easy', name: 'Easy', timeSec: 18, mult: 1 },
  { id: 'medium', name: 'Medium', timeSec: 15, mult: 1.5 },
  { id: 'hard', name: 'Hard', timeSec: 12, mult: 2 }
];

export const QUESTIONS = [
  // === FAMOUS PLAYERS ===
  { cat: 'players', diff: 'easy', q: 'Which player has won the most Ballon d\'Or awards in history?', opts: ['Cristiano Ronaldo', 'Lionel Messi', 'Michel Platini', 'Johan Cruyff'], ans: 1, exp: 'Lionel Messi holds the all-time record with 8 Ballon d\'Or trophies.' },
  { cat: 'players', diff: 'easy', q: 'Which country does Cristiano Ronaldo represent?', opts: ['Spain', 'Brazil', 'Portugal', 'Argentina'], ans: 2, exp: 'Cristiano Ronaldo is Portugal\'s all-time top scorer and captain.' },
  { cat: 'players', diff: 'easy', q: 'Which Brazilian legend was nicknamed "O Rei" (The King)?', opts: ['Ronaldo Nazário', 'Ronaldinho', 'Pelé', 'Neymar'], ans: 2, exp: 'Pelé is the only player in history to win three FIFA World Cups.' },
  { cat: 'players', diff: 'easy', q: 'Which French forward scored a hat-trick in the 2022 World Cup Final?', opts: ['Antoine Griezmann', 'Kylian Mbappé', 'Olivier Giroud', 'Karim Benzema'], ans: 1, exp: 'Kylian Mbappé scored 3 goals in the 2022 final against Argentina.' },
  { cat: 'players', diff: 'medium', q: 'Who is the all-time top goalscorer in UEFA Champions League history?', opts: ['Lionel Messi', 'Robert Lewandowski', 'Cristiano Ronaldo', 'Karim Benzema'], ans: 2, exp: 'Cristiano Ronaldo scored 140 goals in the UEFA Champions League.' },
  { cat: 'players', diff: 'medium', q: 'Which goalkeeper is the only one to have won the Ballon d\'Or?', opts: ['Gianluigi Buffon', 'Manuel Neuer', 'Lev Yashin', 'Iker Casillas'], ans: 2, exp: 'Soviet goalkeeper Lev Yashin ("The Black Spider") won the Ballon d\'Or in 1963.' },
  { cat: 'players', diff: 'medium', q: 'Which English midfielder won the 2023 Golden Boy award at Real Madrid?', opts: ['Phil Foden', 'Jude Bellingham', 'Bukayo Saka', 'Declan Rice'], ans: 1, exp: 'Jude Bellingham won the 2023 Golden Boy and Kopa Trophy.' },
  { cat: 'players', diff: 'medium', q: 'Who scored the famous "Hand of God" goal in the 1986 World Cup?', opts: ['Diego Maradona', 'Jorge Valdano', 'Gabriel Batistuta', 'Mario Kempes'], ans: 0, exp: 'Diego Maradona scored both the "Hand of God" and the "Goal of the Century" vs England.' },
  { cat: 'players', diff: 'hard', q: 'Which player won the Champions League with three different clubs?', opts: ['Cristiano Ronaldo', 'Clarence Seedorf', 'Zlatan Ibrahimović', 'Samuel Eto\'o'], ans: 1, exp: 'Clarence Seedorf won with Ajax (1995), Real Madrid (1998), and AC Milan (2003, 2007).' },
  { cat: 'players', diff: 'hard', q: 'Who holds the record for the fastest hat-trick in Premier League history (2m 56s)?', opts: ['Robbie Fowler', 'Sadio Mané', 'Mohamed Salah', 'Sergio Agüero'], ans: 1, exp: 'Sadio Mané scored 3 goals in 2 minutes 56 seconds for Southampton vs Aston Villa in 2015.' },
  { cat: 'players', diff: 'hard', q: 'Which defender won the Ballon d\'Or in 2006?', opts: ['Paolo Maldini', 'Fabio Cannavaro', 'Cafu', 'Roberto Carlos'], ans: 1, exp: 'Fabio Cannavaro won the 2006 Ballon d\'Or after captaining Italy to World Cup glory.' },
  { cat: 'players', diff: 'easy', q: 'Which Norwegian striker broke the single-season Premier League scoring record with 36 goals?', opts: ['Martin Ødegaard', 'Erling Haaland', 'Ole Gunnar Solskjær', 'John Carew'], ans: 1, exp: 'Erling Haaland netted 36 league goals in his debut 2022–23 Man City season.' },

  // === WORLD CUP & EUROS ===
  { cat: 'worldcup', diff: 'easy', q: 'Which nation has won the most FIFA World Cup titles (5)?', opts: ['Germany', 'Italy', 'Brazil', 'Argentina'], ans: 2, exp: 'Brazil won the World Cup in 1958, 1962, 1970, 1994, and 2002.' },
  { cat: 'worldcup', diff: 'easy', q: 'Which country won the 2022 FIFA World Cup in Qatar?', opts: ['France', 'Argentina', 'Croatia', 'Brazil'], ans: 1, exp: 'Argentina defeated France on penalties after a thrilling 3–3 draw.' },
  { cat: 'worldcup', diff: 'easy', q: 'Which country hosted and won the very first FIFA World Cup in 1930?', opts: ['Brazil', 'Uruguay', 'Italy', 'Argentina'], ans: 1, exp: 'Uruguay hosted the 1930 tournament and beat Argentina 4–2 in the final.' },
  { cat: 'worldcup', diff: 'easy', q: 'Who won UEFA Euro 2024 in Germany?', opts: ['England', 'Spain', 'France', 'Germany'], ans: 1, exp: 'Spain defeated England 2–1 in the Euro 2024 final in Berlin.' },
  { cat: 'worldcup', diff: 'medium', q: 'Who is the all-time leading goalscorer in FIFA World Cup history (16 goals)?', opts: ['Ronaldo Nazário', 'Gerd Müller', 'Miroslav Klose', 'Lionel Messi'], ans: 2, exp: 'Germany\'s Miroslav Klose scored 16 goals across four World Cups (2002–2014).' },
  { cat: 'worldcup', diff: 'medium', q: 'Which African nation became the first to reach a World Cup semi-final in 2022?', opts: ['Senegal', 'Ghana', 'Cameroon', 'Morocco'], ans: 3, exp: 'Morocco defeated Spain and Portugal to reach the 2022 World Cup semi-finals.' },
  { cat: 'worldcup', diff: 'medium', q: 'Which country famously won UEFA Euro 2004 as 150-1 underdogs?', opts: ['Denmark', 'Greece', 'Czech Republic', 'Portugal'], ans: 1, exp: 'Greece beat hosts Portugal 1–0 in the Euro 2004 final.' },
  { cat: 'worldcup', diff: 'hard', q: 'Who scored the fastest goal in FIFA World Cup history (10.89 seconds)?', opts: ['Hakan Şükür', 'Clint Dempsey', 'Bryan Robson', 'Vaclav Mašek'], ans: 0, exp: 'Turkey\'s Hakan Şükür scored after 10.89 seconds against South Korea in 2002.' },
  { cat: 'worldcup', diff: 'hard', q: 'Who was the first nation to win the World Cup outside its own continent?', opts: ['Argentina', 'Brazil', 'Germany', 'Italy'], ans: 1, exp: 'Brazil won the 1958 World Cup in Sweden — the first South American win in Europe.' },
  { cat: 'worldcup', diff: 'medium', q: 'In which year did England win their only FIFA World Cup?', opts: ['1962', '1966', '1970', '1974'], ans: 1, exp: 'England beat West Germany 4–2 at Wembley in the 1966 World Cup final.' },

  // === CHAMPIONS LEAGUE & CLUBS ===
  { cat: 'clubs', diff: 'easy', q: 'Which club has won the most UEFA Champions League / European Cup titles?', opts: ['AC Milan', 'Bayern Munich', 'Real Madrid', 'Liverpool'], ans: 2, exp: 'Real Madrid leads with 15 European Cup / Champions League trophies.' },
  { cat: 'clubs', diff: 'easy', q: 'Which English club is known as "The Red Devils"?', opts: ['Liverpool', 'Arsenal', 'Manchester United', 'Chelsea'], ans: 2, exp: 'Manchester United\'s iconic nickname is The Red Devils.' },
  { cat: 'clubs', diff: 'easy', q: 'What is the name of FC Barcelona\'s famous home stadium?', opts: ['Santiago Bernabéu', 'Camp Nou', 'San Siro', 'Mestalla'], ans: 1, exp: 'Camp Nou in Barcelona is Europe\'s largest football stadium.' },
  { cat: 'clubs', diff: 'easy', q: 'Which club won the 2022–23 Premier League, FA Cup, and Champions League Treble?', opts: ['Liverpool', 'Manchester City', 'Arsenal', 'Chelsea'], ans: 1, exp: 'Pep Guardiola\'s Manchester City completed the historic Treble in June 2023.' },
  { cat: 'clubs', diff: 'medium', q: 'Which German club went unbeaten for the entire 2023–24 Bundesliga season?', opts: ['Bayern Munich', 'Borussia Dortmund', 'Bayer Leverkusen', 'RB Leipzig'], ans: 2, exp: 'Xabi Alonso\'s Bayer Leverkusen won the Bundesliga unbeaten ("Neverlusen").' },
  { cat: 'clubs', diff: 'medium', q: 'Which Premier League club went unbeaten for 38 games in 2003–04 ("The Invincibles")?', opts: ['Chelsea', 'Manchester United', 'Arsenal', 'Liverpool'], ans: 2, exp: 'Arsène Wenger\'s Arsenal finished 2003–04 with 26 wins and 12 draws.' },
  { cat: 'clubs', diff: 'medium', q: 'Which Italian clubs share the iconic San Siro stadium in Milan?', opts: ['Juventus & Torino', 'AC Milan & Inter Milan', 'AS Roma & Lazio', 'Napoli & Fiorentina'], ans: 1, exp: 'AC Milan and Inter Milan both play home matches at the San Siro (Stadio Giuseppe Meazza).' },
  { cat: 'clubs', diff: 'hard', q: 'Which Scottish club became the first British team to win the European Cup in 1967?', opts: ['Rangers', 'Celtic', 'Aberdeen', 'Hearts'], ans: 1, exp: 'Celtic\'s "Lisbon Lions" beat Inter Milan 2–1 in the 1967 European Cup Final.' },
  { cat: 'clubs', diff: 'hard', q: 'Which club won back-to-back European Cups in 1979 and 1980 under Brian Clough?', opts: ['Aston Villa', 'Leeds United', 'Nottingham Forest', 'Derby County'], ans: 2, exp: 'Nottingham Forest won consecutive European Cups in 1979 and 1980.' },
  { cat: 'clubs', diff: 'medium', q: 'Which club holds the record for the most UEFA Europa League titles (7)?', opts: ['Atlético Madrid', 'Sevilla', 'Inter Milan', 'Liverpool'], ans: 1, exp: 'Sevilla FC has won the UEFA Cup / Europa League a record 7 times.' },

  // === RULES & RECORDS ===
  { cat: 'rules', diff: 'easy', q: 'How many players from one team are on the pitch during a standard football match?', opts: ['9', '10', '11', '12'], ans: 2, exp: 'Each team fields 11 players on the pitch, including 1 goalkeeper.' },
  { cat: 'rules', diff: 'easy', q: 'How long is a standard regulation football match (excluding stoppage/extra time)?', opts: ['80 minutes', '90 minutes', '100 minutes', '60 minutes'], ans: 1, exp: 'A match consists of two 45-minute halves, totaling 90 minutes.' },
  { cat: 'rules', diff: 'easy', q: 'What happens when a player receives two yellow cards in the same match?', opts: ['Warning only', '10-minute sin bin', 'Red card & sent off', 'Penalty kick'], ans: 2, exp: 'Two yellow cards equal a red card, resulting in immediate dismissal.' },
  { cat: 'rules', diff: 'easy', q: 'From what distance is a standard penalty kick taken?', opts: ['10 yards', '12 yards (11m)', '15 yards', '18 yards'], ans: 1, exp: 'The penalty spot is located 12 yards (11 meters) from the goal line.' },
  { cat: 'rules', diff: 'medium', q: 'In which year was VAR (Video Assistant Referee) first used at a FIFA World Cup?', opts: ['2014', '2018', '2022', '2010'], ans: 1, exp: 'VAR made its FIFA World Cup debut at Russia 2018.' },
  { cat: 'rules', diff: 'medium', q: 'Can a player be caught offside directly from a throw-in?', opts: ['Yes, always', 'Only in the penalty box', 'No, never', 'Only in extra time'], ans: 2, exp: 'Under Law 11, there is no offside offense directly from a throw-in, corner kick, or goal kick.' },
  { cat: 'rules', diff: 'medium', q: 'What is the maximum number of substitutes allowed per team in standard FIFA competitions (since 2022)?', opts: ['3', '4', '5', '7'], ans: 2, exp: 'FIFA permanently adopted 5 substitutions per match in 2022 (plus 1 in extra time).' },
  { cat: 'rules', diff: 'hard', q: 'Who holds the Guinness World Record for the most career official goals scored by a goalkeeper (131)?', opts: ['José Luis Chilavert', 'Rogério Ceni', 'Jorge Campos', 'René Higuita'], ans: 1, exp: 'Brazilian goalkeeper Rogério Ceni scored 131 career goals for São Paulo via free kicks and penalties.' },
  { cat: 'rules', diff: 'hard', q: 'In what year were yellow and red cards first introduced at the FIFA World Cup?', opts: ['1966', '1970', '1974', '1978'], ans: 1, exp: 'Ken Aston invented the traffic-light card system, debuting at Mexico 1970.' },
  { cat: 'rules', diff: 'hard', q: 'What is the minimum circumference of a FIFA regulation size 5 match ball?', opts: ['58 cm', '63 cm', '68 cm', '72 cm'], ans: 2, exp: 'Under IFAB Law 2, a regulation ball must measure between 68 cm and 70 cm in circumference.' }
];

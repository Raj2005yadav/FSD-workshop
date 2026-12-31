import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from './config/db';
import { MatchModel } from './models/Match';
import { PredictionModel } from './models/Prediction';
import { TeamModel } from './models/Team';
import { TournamentModel } from './models/Tournament';
import { UserModel } from './models/User';

/**
 * Explicit CLI seed script for MongoDB (run manually with: npm run seed).
 * Reads seed passwords from environment variables or falls back to local dev values.
 */
async function seed() {
  const connected = await connectDB();
  if (!connected) {
    console.error('[Seed] Aborted: MongoDB is not connected. Set MONGODB_URI first.');
    process.exit(1);
  }

  const orgPassword = process.env.SEED_ORGANISER_PASSWORD || 'Organiser@123';
  const scrPassword = process.env.SEED_SCORER_PASSWORD || 'Scorer@123';
  const fanPassword = process.env.SEED_FAN_PASSWORD || 'Fan@12345';

  const upsertUser = async (data: {
    email: string;
    name: string;
    password: string;
    role: 'organiser' | 'scorer' | 'fan';
    rollNo: string;
    branch: string;
    section: string;
    semester: string;
    favoriteSport: 'Cricket' | 'Football' | 'Valorant' | 'BGMI' | 'Badminton' | 'Table Tennis';
  }) => {
    const existing = await UserModel.findOne({ email: data.email });
    if (existing) return existing;
    const passwordHash = await bcrypt.hash(data.password, 12);
    return UserModel.create({
      name: data.name,
      email: data.email,
      passwordHash,
      role: data.role,
      rollNo: data.rollNo,
      branch: data.branch,
      section: data.section,
      semester: data.semester,
      favoriteSport: data.favoriteSport,
    });
  };

  const organiser = await upsertUser({
    email: 'ankit.sharma@abes.ac.in',
    name: 'Prof. Ankit Sharma',
    password: orgPassword,
    role: 'organiser',
    rollNo: 'FAC-CSE-042',
    branch: 'CSE – Data Science',
    section: 'Sports Committee',
    semester: 'Faculty Coordinator',
    favoriteSport: 'Cricket',
  });

  const scorer = await upsertUser({
    email: 'rohan.verma25@abes.ac.in',
    name: 'Rohan Verma',
    password: scrPassword,
    role: 'scorer',
    rollNo: '2503215400189',
    branch: 'CSE – Data Science',
    section: 'CSE-DS-B',
    semester: 'Semester III',
    favoriteSport: 'Football',
  });

  const fan = await upsertUser({
    email: 'raj.yadav25@abes.ac.in',
    name: 'Raj Mahendra Yadav',
    password: fanPassword,
    role: 'fan',
    rollNo: '2503215400225',
    branch: 'CSE – Data Science',
    section: 'CSE-DS-C',
    semester: 'Semester III',
    favoriteSport: 'Cricket',
  });

  const existingTour = await TournamentModel.findOne({ code: 'BB-CRK-26' });
  if (existingTour) {
    console.log('[Seed] Sample tournaments already exist. Skipping duplicate seed.');
    await disconnectDB();
    return;
  }

  const now = new Date();
  const daysFromNow = (days: number, hoursUtc = 14) => {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() + days);
    d.setUTCHours(hoursUtc, 0, 0, 0);
    return d;
  };

  const cricket = await TournamentModel.create({
    code: 'BB-CRK-26',
    name: 'ABES Premier Cricket Cup',
    sport: 'Cricket',
    category: 'Sports',
    format: 'Knockout',
    startDate: daysFromNow(-1, 9),
    endDate: daysFromNow(4, 18),
    venue: 'ABES Main Cricket Ground',
    maxTeams: 8,
    description:
      'Annual 10-over inter-department knockout cricket championship hosted by the ABES Sports Committee.',
    prizeNote: 'Championship Trophy, Winner Medals & Department Shield (No Cash Betting)',
    rules: [
      '10 overs per side; powerplay for the first 3 overs.',
      'Maximum 2 overs per bowler; 11 playing members plus 2 substitutes.',
      'If a team withdraws, the opponent advances via Walkover.',
    ],
    status: 'live',
    featured: true,
    organiser: organiser._id,
  });

  const futsal = await TournamentModel.create({
    code: 'BB-FTB-26',
    name: 'Inter-Branch Futsal Trophy',
    sport: 'Football',
    category: 'Sports',
    format: 'Round-Robin',
    startDate: daysFromNow(5, 9),
    endDate: daysFromNow(9, 18),
    venue: 'ABES Futsal Turf',
    maxTeams: 6,
    description: 'High-tempo 7-a-side round-robin football league across campus departments.',
    prizeNote: 'Gold Cup, Best Goalkeeper & Golden Boot Trophy',
    rules: ['Two halves of 15 minutes each.', '3 pts win, 1 pt draw, 0 pts loss.'],
    status: 'upcoming',
    featured: true,
    organiser: organiser._id,
  });

  const createTeam = (
    name: string,
    shortName: string,
    department: string,
    captainName: string,
    captainRollNo: string,
    wins = 0,
    losses = 0,
    recentForm: Array<'W' | 'L' | 'D'> = []
  ) =>
    TeamModel.create({
      name,
      shortName,
      tournament: cricket._id,
      sport: 'Cricket',
      department,
      captain: fan._id,
      captainName,
      captainRollNo,
      players: [
        { name: captainName, rollNo: captainRollNo, position: 'Captain' },
        { name: 'Siddharth Mishra', rollNo: '2503215400214', position: 'All-rounder' },
      ],
      status: 'approved',
      wins,
      losses,
      draws: 0,
      recentForm,
    });

  const [cds, itc, ech, mei] = await Promise.all([
    createTeam('CSE-DS Strikers', 'CDS', 'CSE – Data Science', 'Aman Tiwari', '2503215400201', 4, 0, ['W', 'W', 'W', 'W']),
    createTeam('IT Challengers', 'ITC', 'Information Technology', 'Devansh Gupta', '2503213000105', 2, 2, ['W', 'L', 'W', 'L']),
    createTeam('ECE Hurricanes', 'ECH', 'ECE', 'Pranav Nair', '2503214000042', 3, 1, ['W', 'W', 'L', 'W']),
    createTeam('ME Ironclads', 'MEI', 'Mechanical Engineering', 'Vikram Rawat', '2503212000031', 1, 3, ['L', 'W', 'L', 'L']),
  ]);

  const finalMatch = await MatchModel.create({
    code: 'CRK-FIN',
    tournament: cricket._id,
    sport: 'Cricket',
    round: 'Final',
    bracketSlot: 1,
    teamA: { team: null, name: 'Winner SF 1', shortName: 'SF1', score: 0 },
    teamB: { team: null, name: 'Winner SF 2', shortName: 'SF2', score: 0 },
    scheduledStart: daysFromNow(3, 14),
    venue: 'ABES Main Ground — Centre Pitch',
    status: 'upcoming',
    predictionPoints: 50,
    scorer: scorer._id,
  });

  const sf1 = await MatchModel.create({
    code: 'CRK-SF1',
    tournament: cricket._id,
    sport: 'Cricket',
    round: 'Semifinal',
    bracketSlot: 1,
    nextMatch: finalMatch._id,
    nextMatchSide: 'teamA',
    teamA: { team: cds._id, name: cds.name, shortName: cds.shortName, score: 86, subScore: '7.2 ov' },
    teamB: { team: ech._id, name: ech.name, shortName: ech.shortName, score: 78, subScore: '7.0 ov' },
    scheduledStart: daysFromNow(0, 11),
    venue: 'ABES Main Ground — Pitch A',
    status: 'live',
    periodLabel: '2nd Inn · 7.2/10 ov',
    scoreSummary: 'Strikers leading by 8 runs',
    predictionPoints: 30,
    scorer: scorer._id,
  });

  await MatchModel.create({
    code: 'CRK-SF2',
    tournament: cricket._id,
    sport: 'Cricket',
    round: 'Semifinal',
    bracketSlot: 2,
    nextMatch: finalMatch._id,
    nextMatchSide: 'teamB',
    teamA: { team: itc._id, name: itc.name, shortName: itc.shortName, score: 0 },
    teamB: { team: mei._id, name: mei.name, shortName: mei.shortName, score: 0 },
    scheduledStart: daysFromNow(2, 15),
    venue: 'ABES Main Ground — Pitch A',
    status: 'upcoming',
    periodLabel: 'Starts 3:00 PM',
    scoreSummary: 'Toss at 2:40 PM',
    predictionPoints: 30,
    scorer: scorer._id,
  });

  await PredictionModel.create({
    fan: fan._id,
    match: sf1._id,
    tournament: cricket._id,
    selectedWinner: cds._id,
    selectedWinnerName: cds.name,
    outcome: 'pending',
    points: 0,
  });

  console.log('[Seed] Seeded MongoDB successfully.');
  console.log(`[Seed] Tournaments created: ${cricket.name}, ${futsal.name}`);
  console.log('[Seed] Seeded accounts (passwords from env vars or dev defaults):');
  console.log('  - Organiser: ankit.sharma@abes.ac.in');
  console.log('  - Scorer:    rohan.verma25@abes.ac.in');
  console.log('  - Fan:       raj.yadav25@abes.ac.in');

  await disconnectDB();
}

seed().catch(async (err) => {
  console.error('[Seed] Failed:', err);
  await disconnectDB();
  process.exit(1);
});

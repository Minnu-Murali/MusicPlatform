// server.js
const express = require('express');
const session = require('express-session');
const path = require('path');
const { mongoose, User, Music } = require('./models');

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: 'my_secret_key',
  resave: false,
  saveUninitialized: false
}));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use((req, res, next) => {
  res.locals.session = req.session;
  next();
});

const protectedRoutes = [
  '/profile', '/cart', '/checkout', '/purchase-history',
  '/edit-profile', '/admin', '/manage_users', '/manage_music', '/add-music'
];
app.use((req, res, next) => {
  if (protectedRoutes.includes(req.path) && !req.session.loggedIn) {
    return res.redirect('/login');
  }
  next();
});

app.get('/', (req, res) => res.render('index', { title: 'Home' }));
app.get('/register', (req, res) => res.render('register', { title: 'Register' }));

app.get('/register', (req, res) =>
  res.render('register', { title: 'Register', error: null })
);

// POST /register – validate passwords and create user
app.post('/register', async (req, res) => {
  const { username, email, password, confirmPassword, isPremium } = req.body;

  if (password !== confirmPassword) {
    return res.render('register', {
      title: 'Register',
      error: 'Passwords do not match'
    });
  }

  try {
    await User.create({
      username,
      email,
      password,
      isPremium: isPremium === 'true' // ✅ checkbox value
    });

    res.redirect('/login');
  } catch (err) {
    console.error(err);
    res.render('register', {
      title: 'Register',
      error: 'Error registering user, please try again'
    });
  }
});



app.get('/login', (req, res) => res.render('login', { title: 'Login' }));
// app.post('/login', async (req, res) => {
//   try {
//     const user = await User.findOne({
//       where: { email: req.body.email, password: req.body.password }
//     });
//     if (user) {
//       req.session.loggedIn = true;
//       req.session.username = user.username;
//       return res.redirect('/profile');
//     }
//     res.status(401).send('Invalid credentials. <a href="/login">Try again</a>');
//   } catch (err) {
//     console.error(err);
//     res.status(500).send('Server error');
//   }
// });

app.post('/login', async (req, res) => {
  try {
    const user = await User.findOne({ email: req.body.email, password: req.body.password });
    if (user) {
      req.session.loggedIn = true;
      req.session.username = user.username;
      req.session.user = user;
      
      req.session.user = {
        _id: user._id,
        username: user.username,
        isPremium: user.isPremium
      };

      if (req.session.pendingCart) {
        const music = await Music.findById(req.session.pendingCart);
        if (!req.session.cart) req.session.cart = [];
        req.session.cart.push(music);
        delete req.session.pendingCart;
        return res.redirect('/cart');
      }

      return res.redirect('/profile');
    } else {
      return res.render('login', { title: 'Login', error: 'Invalid credentials' });
    }
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error');
  }
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

app.get('/profile', (req, res) => res.render('profile', { title: 'Profile' }));
app.get('/edit-profile', (req, res) => res.render('edit_profile', { title: 'Edit Profile' }));
app.post('/edit-profile', async (req, res) => {
  try {
    const user = await User.findOne({ where: { username: req.session.username } });
    if (user) {
      await user.update({ username: req.body.username });
      req.session.username = req.body.username;
      return res.redirect('/profile');
    }
  } catch (err) {
    console.error(err);
  }
  res.status(400).send('Profile update failed.');
});

app.get('/music/:id', async (req, res) => {
  try {
    const song = await Music.findByPk(req.params.id);
    if (!song) return res.status(404).send('Song not found');
    res.render('music_details', { title: song.title, title: song.title });
  } catch {
    res.status(500).send('Server error');
  }
});

app.get('/add-music', async (req, res) => {
  try {
    const musicList = await Music.find().limit(5);
    res.render('addMusic', { title: 'Add Music', musicList });
  } catch (err) {
    console.error(err);
    res.status(500).send("Unable to load music.");
  }
});

app.post('/add-to-cart', async (req, res) => {
  const musicId = req.body.musicId;

  if (!req.session.loggedIn) {
    req.session.pendingCart = musicId;
    return res.redirect('/login');
  }

  const music = await Music.findById(musicId);
  if (!music) return res.status(404).send("Music not found");

  if (!req.session.cart) req.session.cart = [];

  // ✅ Now that music is defined, check if it exists in cart
  const existing = req.session.cart.find(item => item._id == music._id.toString());

  if (existing) {
    existing.quantity += 1;
  } else {
    req.session.cart.push({
      _id: music._id,
      title: music.title,
      price: music.price,
      quantity: 1
    });
  }

  res.redirect('/cart');
});


app.get('/cart', (req, res) => {
  if (!req.session.loggedIn) return res.redirect('/login');

  const cart = req.session.cart || [];
  res.render('cart', { title: 'Your Cart', cart });
});


app.get('/checkout', (req, res) => res.render('checkout', { title: 'Checkout' }));
app.post('/checkout', (req, res) => {
  req.session.purchases = req.session.purchases || [];
  if (req.session.cart) {
    req.session.purchases.push(...req.session.cart);
    req.session.cart = [];
  }
  res.redirect('/purchase-history');
});

app.get('/purchase-history', (req, res) => res.render('purchase_history', { title: 'Purchase History' }));

app.get('/genres', (req, res) => res.render('genres', { title: 'Genres' }));
app.get('/genre/:name', async (req, res) => {
  try {
    const songs = await Music.findAll({ where: { genre: req.params.name } });
    res.render('genre_detail', {
      title: `Genre: ${req.params.name}`,
      genreName: req.params.name,
      songs
    });
  } catch {
    res.status(500).send('Server error');
  }
});

app.get('/admin', (req, res) => res.render('admin', { title: 'Admin Panel' }));
app.get('/manage_music', async (req, res) => {
  const musics = await Music.findAll();
  res.render('manage_music', { title: 'Manage Music', musics });
});
app.get('/manage_users', async (req, res) => {
  const users = await User.findAll();
  res.render('manage_users', { title: 'Manage Users', users });
});



app.get('/contact', (req, res) => res.render('contact', { title: 'Contact Us' }));
app.post('/contact', (req, res) => res.send('Thanks for your message!'));
app.get('/faq', (req, res) => res.render('faq', { title: 'FAQs' }));
app.get('/search', (req, res) => res.render('search', { title: 'Search' }));
app.get('/terms', (req, res) => res.render('terms', { title: 'Terms' }));




app.get('/music/:id', async (req, res) => {
  try {
    const song = await Music.findByPk(req.params.id);
    if (!song) return res.status(404).send('Song not found');
    res.render('music_details', { title: song.title, song });
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error');
  }
});



const { Playlist } = require('./models');

app.post('/add-to-playlist', async (req, res) => {
  if (!req.session.loggedIn) return res.redirect('/login');

  try {
    const musicId = req.body.musicId;
    const userId = req.session.user._id;

    // Avoid duplicate playlist entries
    const exists = await Playlist.findOne({ userId, music: musicId });
    if (!exists) {
      await Playlist.create({ userId, music: musicId });
    }

    res.redirect('/playlist');
  } catch (err) {
    console.error("Error adding to playlist:", err);
    res.status(500).send("Failed to add to playlist.");
  }
});

app.get('/playlist', async (req, res) => {
  if (!req.session.loggedIn) return res.redirect('/login');

  const userId = req.session.user._id;
  const playlist = await Playlist.find({ userId }).populate('music');
  res.render('playlist', { title: 'Your Playlist', playlist });
});


app.post('/download', async (req, res) => {
  if (!req.session.loggedIn) return res.redirect('/login');

  const user = await User.findById(req.session.user._id);
  const musicId = req.body.musicId;

  if (!user.isPremium) {
    req.session.downloads = req.session.downloads || [];
    if (req.session.downloads.length >= 2) {
      return res.send("Free trial users can only download 2 songs.");
    }
    req.session.downloads.push(musicId);
  }

  const music = await Music.findById(musicId);
  res.send(`Downloading: ${music.title}`);
});

app.get('/preview-music', async (req, res) => {
  if (!req.session.loggedIn) return res.redirect('/login');

  const user = await User.findById(req.session.user._id);

  if (!user) return res.status(404).send('User not found');

  if (user.isPremium) {
    const musicList = await Music.find().limit(10); // or however many you want
    return res.render('preview_music', { title: 'Preview Music', musicList, isPremium: true });
  } else {
    return res.render('preview_music', { title: 'Preview Music', isPremium: false });
  }
});

app.post('/upgrade-premium', async (req, res) => {
  if (!req.session.loggedIn) return res.redirect('/login');

  try {
    const userId = req.session.user._id;
    await User.findByIdAndUpdate(userId, { isPremium: true });

    // Update session info
    req.session.user.isPremium = true;

    res.redirect('/profile');
  } catch (err) {
    console.error("Error upgrading to premium:", err);
    res.status(500).send("Unable to upgrade to premium. Please try again.");
  }
});



app.listen(3000, () => console.log('Server listening at http://localhost:3000'));

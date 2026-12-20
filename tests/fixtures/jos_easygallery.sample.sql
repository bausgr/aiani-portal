-- A handful of rows in the shape of the 2008 dump (aiani.sql)
CREATE TABLE `jos_easygallery` (
  `id` int(11) NOT NULL auto_increment,
  `cid` int(11) NOT NULL default '0',
  `name` varchar(255) NOT NULL default '',
  `name_eng` varchar(255) NOT NULL,
  `description` text NOT NULL,
  `description_eng` text NOT NULL,
  `path` varchar(255) NOT NULL default '',
  `default` tinyint(1) NOT NULL default '0',
  `ordering` int(11) NOT NULL default '0',
  `state` tinyint(1) NOT NULL default '0',
  PRIMARY KEY  (`id`)
) ENGINE=MyISAM DEFAULT CHARSET=utf8;

INSERT INTO `jos_easygallery` (`id`, `cid`, `name`, `name_eng`, `description`, `description_eng`, `path`, `default`, `ordering`, `state`) VALUES
(3279, 14, 'Αιανή (Αιανή)', 'EANI (EANI)', 'Η Αιανή είναι κτισμένη στα νοτιοανατολικά ριζώματα των προβούνων του Βούρινου.', 'Eani is located on the southeastern roots of the pre-mountain of Vourinos.', '3279.jpg', 1, 1, 1),
(2937, 29, 'Ναός Κοιμήσεως', 'Temple of the Assumption', 'Ο ναός χτίστηκε το 1910.', 'The temple was built in 1910.', '2937.jpg', 1, 1, 1),
(2938, 29, 'Ναός Κοιμήσεως', 'Temple of the Assumption', 'Ο ναός χτίστηκε το 1910.', 'The temple was built in 1910.', '2938.JPG', 0, 2, 1),
(2939, 29, 'Ναός Κοιμήσεως', 'Temple of the Assumption', 'Ο ναός χτίστηκε το 1910.', 'The temple was built in 1910.', '2939.jpg', 0, 3, 1),
(3301, 29, 'Ναός Κοιμήσεως', 'Temple of the Assumption', 'Ο ναός χτίστηκε το 1910.', 'The temple was built in 1910.', '.jpg', 0, 4, 1),
(3302, 29, 'Ναός Κοιμήσεως', 'Temple of the Assumption', 'Ο ναός χτίστηκε το 1910.', 'The temple was built in 1910.', '5000.jpg', 0, 5, 1),
(2950, 39, 'Ναός Αγίου Δημητρίου', '', 'Ο ''Άγιος Δημήτριος'' είναι ο πολιούχος.
Η γιορτή του είναι στις 26 Οκτωβρίου.', '', '2950.jpg', 1, 1, 1),
(3167, 46, 'Εκκλησία Αγίας Άννας', 'Church of Saint Anna', 'Κείμενο Α', 'Text A', '3167.jpg', 1, 1, 1),
(3168, 46, 'Εκκλησία Αγίας Άννας', 'Church of Saint Anna', 'Κείμενο Β', 'Text B', '3168.jpg', 0, 2, 1),
(3224, 58, 'Άγνωστο', 'Unknown', 'Δεν ανήκει πουθενά', '', '3224.jpg', 0, 1, 1),
(3225, 58, 'Άγνωστο', 'Unknown', 'Δεν ανήκει πουθενά', '', '3225.jpg', 0, 2, 1);

-- A handful of rows in the shape of the 2008 dump (aiani.sql)
CREATE TABLE `jos_categories` (
  `id` int(11) NOT NULL auto_increment,
  `parent_id` int(11) NOT NULL default '0',
  `title` varchar(50) NOT NULL default '',
  `title_eng` varchar(255) NOT NULL,
  `name` varchar(255) NOT NULL default '',
  `name_eng` varchar(255) NOT NULL,
  `image` varchar(100) NOT NULL default '',
  `section` varchar(50) NOT NULL default '',
  `image_position` varchar(10) NOT NULL default '',
  `description` text NOT NULL,
  `published` tinyint(1) NOT NULL default '0',
  `checked_out` int(11) unsigned NOT NULL default '0',
  `checked_out_time` datetime NOT NULL default '0000-00-00 00:00:00',
  `editor` varchar(50) default NULL,
  `ordering` int(11) NOT NULL default '0',
  `access` tinyint(3) unsigned NOT NULL default '0',
  `count` int(11) NOT NULL default '0',
  `params` text NOT NULL,
  PRIMARY KEY  (`id`)
) ENGINE=MyISAM DEFAULT CHARSET=utf8;

INSERT INTO `jos_categories` (`id`, `parent_id`, `title`, `title_eng`, `name`, `name_eng`, `image`, `section`, `image_position`, `description`, `published`, `checked_out`, `checked_out_time`, `editor`, `ordering`, `access`, `count`, `params`) VALUES
(14, 0, 'Δήμος Αιανής', '', 'Δήμος Αιανής', '', '', 'com_easygallery', 'left', '', 1, 0, '0000-00-00 00:00:00', 'NULL', 1, 0, 0, 'NULL'),
(15, 0, 'Δήμος Σερβιων', '', 'Δήμος Σερβιων', '', '', 'com_easygallery', 'left', '', 1, 0, '0000-00-00 00:00:00', 'NULL', 9, 0, 0, 'NULL'),
(19, 14, 'Αξιοθέατα', '', 'Αξιοθέατα', '', '', 'com_easygallery', 'left', '', 1, 0, '0000-00-00 00:00:00', 'NULL', 6, 0, 0, 'NULL'),
(20, 14, 'Περιβάλλον', '', 'Περιβάλλον', '', '', 'com_easygallery', 'left', '', 1, 0, '0000-00-00 00:00:00', 'NULL', 7, 0, 0, 'NULL'),
(21, 15, 'Αξιοθέατα', '', 'Αξιοθέατα', '', '', 'com_easygallery', 'left', '', 1, 0, '0000-00-00 00:00:00', 'NULL', 5, 0, 0, 'NULL'),
(29, 19, 'Ναός Κοιμήσεως της Θεοτόκου', 'Temple of the Assumption (Virgin Mary)', 'Ναός Κοιμήσεως της Θεοτόκου', 'Temple of the Assumption (Virgin Mary)', 'Temple of the Assumption (Virgin Mary)', 'com_easygallery', 'left', '', 1, 0, '0000-00-00 00:00:00', 'NULL', 3, 0, 0, 'NULL'),
(30, 19, 'Ιερός Ναός Αγίου Νικολάου', 'Holy Temple of Saint Nikolaos', 'Ιερός Ναός Αγίου Νικολάου', 'Holy Temple of Saint Nikolaos', '', 'com_easygallery', 'left', '', 1, 0, '0000-00-00 00:00:00', 'NULL', 17, 0, 0, 'NULL'),
(39, 20, 'Ναός Αγίου Δημητρίου', 'Temple Of Saint Dimitrios', 'Ναός Αγίου Δημητρίου', 'Temple Of Saint Dimitrios', '', 'com_easygallery', 'left', '', 1, 0, '0000-00-00 00:00:00', 'NULL', 26, 0, 0, 'NULL'),
(46, 21, 'Εκκλησία Αγίας Άννας', 'Church of Saint Anna', 'Εκκλησία Αγίας Άννας', 'Church of Saint Anna', '', 'com_easygallery', 'left', '', 1, 0, '0000-00-00 00:00:00', 'NULL', 33, 0, 0, 'NULL');

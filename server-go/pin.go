package main

import "regexp"

var birth8Re = regexp.MustCompile(`^\d{8}$`)
var birth10Re = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}$`)

func normalizeBirthdate(value string) string {
	if birth8Re.MatchString(value) {
		return value[0:4] + "-" + value[4:6] + "-" + value[6:8]
	}
	if birth10Re.MatchString(value) {
		return value
	}
	return ""
}

func defaultKidPin(birthdate string) string {
	n := normalizeBirthdate(birthdate)
	if n == "" {
		return ""
	}
	month := n[5:7]
	day := n[8:10]
	if month < "01" || month > "12" || day < "01" || day > "31" {
		return ""
	}
	return month + day
}

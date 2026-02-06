//This file is to indicate that no data is passed between navigation through log in and sign up

export type AuthStackParams = {
    Login: undefined; //maybe add prefilled username later?
    Signup: undefined;
    Dashboard: undefined;
    //ForgotPassword : undefined; for when we implement the forgot username and password screens
    //ForgotUsername : undefined; 
}